import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { startTestDatabase, type TestDatabase, withClient } from "../testing/index.ts";

// `pnpm db:migrate` must be idempotent; app roles hold exactly the table and function grants of contracts §2.

let db: TestDatabase;

beforeAll(async () => {
  db = await startTestDatabase();
});

afterAll(async () => {
  await db.stop();
});

describe("cluster", () => {
  it("is PostgreSQL 18 with UTF-8 and the ICU nb-NO collation (POSTGRES_INITDB_ARGS)", async () => {
    const rows = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<Record<string, string>>(
        `select current_setting('server_version_num')::int / 10000 as major, datlocprovider as provider,
           datlocale as locale, pg_encoding_to_char(encoding) as encoding, current_setting('password_encryption') as pw,
           (select string_agg(x, '' order by x) from unnest(array['å', 'z', 'ø', 'æ', 'a']) x) as sorted
         from pg_database where datname = current_database()`,
      );
      return result.rows;
    });
    expect(rows).toEqual([
      { major: 18, provider: "i", locale: "nb-NO", encoding: "UTF8", pw: "scram-sha-256", sorted: "azæøå" },
    ]);
  });
});

const APP_GROUPS = ["app_public", "app_staff", "app_worker"];

/** Everything the bootstrap and migrations manage, as sorted text rows. */
const SNAPSHOT_QUERIES: Readonly<Record<string, string>> = {
  roles: `select rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolbypassrls,
            rolconnlimit, rolpassword
          from pg_authid where rolname !~ '^pg_' order by rolname`,
  memberships: `select r.rolname as role, m.rolname as member, am.inherit_option, am.set_option, am.admin_option
                from pg_auth_members am join pg_roles r on r.oid = am.roleid join pg_roles m on m.oid = am.member
                where r.rolname !~ '^pg_' order by 1, 2`,
  database: "select datname, pg_get_userbyid(datdba) as owner, datacl::text from pg_database where datname = current_database()",
  schemas: `select nspname, pg_get_userbyid(nspowner) as owner, nspacl::text from pg_namespace
            where nspname !~ '^pg_' and nspname <> 'information_schema' order by 1`,
  relations: `select n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) as owner, c.relacl::text,
                c.relrowsecurity
              from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' order by 1, 2`,
  functions: `select n.nspname, p.oid::regprocedure::text as signature, pg_get_userbyid(p.proowner) as owner,
                p.proacl::text, p.prosecdef, p.proconfig::text, md5(p.prosrc) as body
              from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' order by 1, 2`,
  policies: "select schemaname, tablename, policyname, roles::text, cmd, qual from pg_policies order by 1, 2, 3",
  defaultAcl: `select pg_get_userbyid(defaclrole) as role, coalesce(n.nspname, '') as schema, defaclobjtype,
                 defaclacl::text
               from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace order by 1, 2, 3`,
  drizzleMigrations: "select hash, created_at from drizzle.__drizzle_migrations order by id",
  graphileMigrations: "select id, breaking from graphile_worker.migrations order by id",
};

async function snapshot(): Promise<Record<string, unknown[]>> {
  return withClient(db.urls.admin, async (admin) => {
    const result: Record<string, unknown[]> = {};
    for (const [name, sql] of Object.entries(SNAPSHOT_QUERIES)) {
      result[name] = (await admin.query(sql)).rows;
    }
    return result;
  });
}

/** Objects outside the system catalogs on which `role` holds any privilege, as "kind schema.name: privileges". */
async function grantsOf(admin: pg.Client, role: string): Promise<string[]> {
  const result = await admin.query<{ grant: string }>(
    `with acl as (
       select 'schema' as kind, nspname as name, (aclexplode(nspacl)).* from pg_namespace
         where nspacl is not null and nspname !~ '^pg_' and nspname <> 'information_schema'
       union all
       select 'relation', n.nspname || '.' || c.relname, (aclexplode(c.relacl)).*
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where c.relacl is not null and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
       union all
       select 'function', p.oid::regprocedure::text, (aclexplode(p.proacl)).*
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where p.proacl is not null and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
     )
     select kind || ' ' || name || ': ' || string_agg(privilege_type, ',' order by privilege_type) as grant
     from acl where grantee = (select oid from pg_roles where rolname = $1)
     group by kind, name order by 1`,
    [role],
  );
  return result.rows.map((row) => row.grant);
}

/** Columns of `table` on which `role` holds `privilege` (column-level and table-level grants alike). */
function columnGrants(role: string, table: string, privilege: string): Promise<string[]> {
  return withClient(db.urls.admin, async (admin) => {
    const result = await admin.query<{ column: string }>(
      `select column_name as column from information_schema.column_privileges
       where grantee = $1 and table_name = $2 and privilege_type = $3 order by 1`,
      [role, table, privilege],
    );
    return result.rows.map((row) => row.column);
  });
}

describe("pnpm db:migrate", () => {
  it("changes nothing when run again", async () => {
    const before = await snapshot();
    expect(before["drizzleMigrations"]?.length).toBeGreaterThanOrEqual(3);
    await db.migrate();
    await db.migrate();
    expect(await snapshot()).toEqual(before);
  });

  it("creates every object as migrator", async () => {
    const owners = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ owner: string }>(
        `select distinct pg_get_userbyid(c.relowner) as owner from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname in ('queue', 'graphile_worker', 'drizzle', 'public')
         union
         select distinct pg_get_userbyid(p.proowner) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('queue', 'graphile_worker', 'audit', 'privacy')
         union
         select distinct pg_get_userbyid(n.nspowner) from pg_namespace n where n.nspname in ('audit', 'privacy')`,
      );
      return result.rows.map((row) => row.owner);
    });
    expect(owners).toEqual(["migrator"]);
  });
});

describe("grants (contracts §2)", () => {
  it("give app_public only its enqueue function and nothing of identity", async () => {
    await withClient(db.urls.admin, async (admin) => {
      expect(await grantsOf(admin, "app_public")).toEqual([
        "function queue.enqueue_public(text,jsonb,text): EXECUTE",
        "schema queue: USAGE",
      ]);
    });
  });

  it("give app_staff its enqueue function, the identity tables (no DELETE on users), audit, privacy and documents (read)", async () => {
    await withClient(db.urls.admin, async (admin) => {
      expect(await grantsOf(admin, "app_staff")).toEqual([
        "function queue.enqueue_staff(text,jsonb,text): EXECUTE",
        "relation public.accounts: DELETE,INSERT,SELECT,UPDATE",
        "relation public.audit_log: SELECT",
        "relation public.documents: SELECT",
        "relation public.erasure_log: SELECT",
        "relation public.retention_rules: INSERT,SELECT,UPDATE",
        "relation public.sessions: DELETE,INSERT,SELECT,UPDATE",
        "relation public.users: INSERT,SELECT",
        "relation public.verifications: DELETE,INSERT,SELECT,UPDATE",
        "schema public: USAGE",
        "schema queue: USAGE",
      ]);
    });
  });

  it("give app_worker the queue log, Graphile Worker's schema, what roles.sync, privacy.retention, ops_status and files.scan need", async () => {
    const grants = await withClient(db.urls.admin, (admin) => grantsOf(admin, "app_worker"));
    const inQueue = grants.filter((grant) => / queue[.:]/.test(grant));
    expect(inQueue).toEqual(["relation queue.enqueue_log: DELETE,SELECT", "schema queue: USAGE"]);
    expect(grants).toContain("relation graphile_worker.migrations: SELECT");
    const outside = grants.filter(
      (grant) => !inQueue.includes(grant) && !/^(schema|relation|function) graphile_worker\b/.test(grant),
    );
    expect(outside).toEqual([
      "function audit.purge_before(timestamp with time zone,text): EXECUTE",
      "function privacy.anonymize_user(uuid,text): EXECUTE",
      "relation public.audit_log: SELECT",
      "relation public.documents: DELETE,INSERT,SELECT,UPDATE",
      "relation public.erasure_log: INSERT,SELECT",
      "relation public.ops_status: INSERT,SELECT,UPDATE",
      "relation public.retention_rules: SELECT",
      "relation public.sessions: DELETE,SELECT",
      "relation public.users: SELECT",
      "schema audit: USAGE",
      "schema privacy: USAGE",
      "schema public: USAGE",
    ]);
    expect(await columnGrants("app_worker", "users", "UPDATE")).toEqual([
      "active",
      "deactivated_at",
      "roles",
      "roles_synced_at",
    ]);
  });

  it("limit column-level writes: app_staff never sets active or Entra keys, nobody chooses audit_log.occurred_at", async () => {
    expect(await columnGrants("app_staff", "users", "UPDATE")).toEqual([
      "display_name",
      "email",
      "email_verified",
      "image",
      "is_guest",
      "last_login_at",
      "locale",
      "roles",
      "roles_synced_at",
      "updated_at",
    ]);
    const auditInsert = ["action", "actor_user_id", "correlation_id", "details", "id", "target_id", "target_type"];
    expect(await columnGrants("app_staff", "audit_log", "INSERT")).toEqual(auditInsert);
    expect(await columnGrants("app_worker", "audit_log", "INSERT")).toEqual(auditInsert);
  });

  it("keep the enqueue entry points SECURITY DEFINER with a pinned search_path (contracts §3)", async () => {
    const functions = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ signature: string; definer: boolean; owner: string; config: string | null }>(
        `select p.oid::regprocedure::text as signature, p.prosecdef as definer,
                pg_get_userbyid(p.proowner) as owner, p.proconfig::text as config
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'queue' order by 1`,
      );
      return result.rows;
    });
    const pinned = { definer: true, owner: "migrator", config: '{"search_path=pg_catalog, pg_temp"}' };
    expect(functions).toEqual([
      expect.objectContaining({ signature: "queue._enqueue(text,jsonb,text,integer)", definer: false }),
      { signature: "queue.enqueue_public(text,jsonb,text)", ...pinned },
      { signature: "queue.enqueue_staff(text,jsonb,text)", ...pinned },
    ]);
  });

  it("keep audit.purge_before and privacy.anonymize_user SECURITY DEFINER with a pinned search_path", async () => {
    const functions = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ signature: string; definer: boolean; owner: string; config: string | null }>(
        `select p.oid::regprocedure::text as signature, p.prosecdef as definer,
                pg_get_userbyid(p.proowner) as owner, p.proconfig::text as config
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('audit', 'privacy') order by 1`,
      );
      return result.rows;
    });
    const config = '{"search_path=pg_catalog, pg_temp"}';
    expect(functions).toEqual([
      { signature: "audit.guard_append_only()", definer: false, owner: "migrator", config },
      { signature: "audit.purge_before(timestamp with time zone,text)", definer: true, owner: "migrator", config },
      { signature: "privacy.anonymize_user(uuid,text)", definer: true, owner: "migrator", config },
    ]);
  });

  it("leave PUBLIC without access to platform schemas and functions", async () => {
    const toPublic = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ grant: string }>(
        `select 'schema ' || n.nspname || ': ' || a.privilege_type as grant
         from pg_namespace n, aclexplode(n.nspacl) a
         where n.nspname in ('public', 'queue', 'graphile_worker', 'drizzle', 'audit', 'privacy') and a.grantee = 0
         union all
         select 'function ' || p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('queue', 'graphile_worker', 'audit', 'privacy')
           and has_function_privilege('public', p.oid, 'EXECUTE')`,
      );
      return result.rows.map((row) => row.grant);
    });
    expect(toPublic).toEqual([]);
  });

  it("reach each app LOGIN role only through its own group", async () => {
    const memberships = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ grant: string }>(
        `select m.rolname || ' -> ' || r.rolname || ' (inherit=' || am.inherit_option || ', set=' || am.set_option
           || ', admin=' || am.admin_option || ')' as grant
         from pg_auth_members am join pg_roles r on r.oid = am.roleid join pg_roles m on m.oid = am.member
         where r.rolname = any($1::text[]) or r.rolname = 'migrator' order by 1`,
        [APP_GROUPS],
      );
      return result.rows.map((row) => row.grant);
    });
    expect(memberships).toEqual([
      // Migrations run after SET ROLE migrator; the login itself has no rights.
      "crm_migrate -> migrator (inherit=false, set=true, admin=false)",
      "crm_public -> app_public (inherit=true, set=false, admin=false)",
      "crm_staff -> app_staff (inherit=true, set=false, admin=false)",
      "crm_worker -> app_worker (inherit=true, set=false, admin=false)",
      // PostgreSQL 16+ grants the creator of a role ADMIN on it (createrole_self_grant is empty: no inherit, no set).
      "migrator -> app_public (inherit=false, set=false, admin=true)",
      "migrator -> app_staff (inherit=false, set=false, admin=true)",
      "migrator -> app_worker (inherit=false, set=false, admin=true)",
    ]);
  });
});
