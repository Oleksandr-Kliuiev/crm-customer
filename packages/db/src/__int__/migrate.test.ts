import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { startTestDatabase, type TestDatabase, withClient } from "../testing/index.ts";

// `pnpm db:migrate` must be idempotent, and S1.1 grants app roles rights on platform objects only (contracts §2).

let db: TestDatabase;

beforeAll(async () => {
  db = await startTestDatabase();
});

afterAll(async () => {
  await db.stop();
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
         where n.nspname in ('queue', 'graphile_worker', 'drizzle')
         union
         select distinct pg_get_userbyid(p.proowner) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('queue', 'graphile_worker')`,
      );
      return result.rows.map((row) => row.owner);
    });
    expect(owners).toEqual(["migrator"]);
  });
});

describe("S1.1 grants (contracts §2)", () => {
  it("give app_public and app_staff only their enqueue function", async () => {
    await withClient(db.urls.admin, async (admin) => {
      expect(await grantsOf(admin, "app_public")).toEqual([
        "function queue.enqueue_public(text,jsonb,text): EXECUTE",
        "schema queue: USAGE",
      ]);
      expect(await grantsOf(admin, "app_staff")).toEqual([
        "function queue.enqueue_staff(text,jsonb,text): EXECUTE",
        "schema queue: USAGE",
      ]);
    });
  });

  it("give app_worker only the queue log and Graphile Worker's schema", async () => {
    const grants = await withClient(db.urls.admin, (admin) => grantsOf(admin, "app_worker"));
    const inQueue = grants.filter((grant) => / queue[.:]/.test(grant));
    expect(inQueue).toEqual(["relation queue.enqueue_log: DELETE,SELECT", "schema queue: USAGE"]);
    expect(grants).toContain("relation graphile_worker.migrations: SELECT");
    const outside = grants.filter(
      (grant) => !inQueue.includes(grant) && !/^(schema|relation|function) graphile_worker\b/.test(grant),
    );
    expect(outside).toEqual([]);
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

  it("leave PUBLIC without access to platform schemas and functions", async () => {
    const toPublic = await withClient(db.urls.admin, async (admin) => {
      const result = await admin.query<{ grant: string }>(
        `select 'schema ' || n.nspname || ': ' || a.privilege_type as grant
         from pg_namespace n, aclexplode(n.nspacl) a
         where n.nspname in ('public', 'queue', 'graphile_worker', 'drizzle') and a.grantee = 0
         union all
         select 'function ' || p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('queue', 'graphile_worker') and has_function_privilege('public', p.oid, 'EXECUTE')`,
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
