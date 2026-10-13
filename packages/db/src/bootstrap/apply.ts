import type pg from "pg";
import { GROUP_ROLE, MIGRATOR_ROLE } from "../roles.ts";
import type { BootstrapPlan } from "./plan.ts";

/** Minimal query surface of a pg client connected as the local superuser. */
export type AdminClient = Pick<pg.ClientBase, "query">;

interface RoleAttributes {
  readonly login: boolean;
  readonly createRole: boolean;
}

interface MembershipOptions {
  readonly inherit: boolean;
  readonly set: boolean;
}

/** Bootstrap changes, described without secrets. An empty list means the run was a no-op. */
export type BootstrapChanges = string[];

interface RoleRow {
  rolsuper: boolean;
  rolcanlogin: boolean;
  rolcreaterole: boolean;
  rolcreatedb: boolean;
  rolbypassrls: boolean;
  rolreplication: boolean;
  rolinherit: boolean;
}

function attributeClause(attributes: RoleAttributes): string {
  return [
    attributes.login ? "LOGIN" : "NOLOGIN",
    attributes.createRole ? "CREATEROLE" : "NOCREATEROLE",
    "NOSUPERUSER NOCREATEDB NOBYPASSRLS NOREPLICATION INHERIT",
  ].join(" ");
}

function matches(row: RoleRow, attributes: RoleAttributes): boolean {
  return (
    row.rolcanlogin === attributes.login &&
    row.rolcreaterole === attributes.createRole &&
    !row.rolsuper &&
    !row.rolcreatedb &&
    !row.rolbypassrls &&
    !row.rolreplication &&
    row.rolinherit
  );
}

/** Builds DDL server-side with format(%I/%L) so names and passwords are always quoted correctly. */
async function execFormatted(client: AdminClient, template: string, args: readonly string[]): Promise<void> {
  const placeholders = args.map((_, index) => `$${index + 1}::text`).join(", ");
  const built = await client.query<{ ddl: string }>(`select format($${args.length + 1}::text, ${placeholders}) as ddl`, [
    ...args,
    template,
  ]);
  const ddl = built.rows[0]?.ddl;
  if (ddl === undefined) throw new Error("bootstrap: failed to build a statement");
  await client.query(ddl);
}

/**
 * Creates the role when missing (with the password, if any) or corrects its attributes when they drift.
 * Passwords of existing roles are not changed, so a re-run is a no-op.
 */
async function ensureRole(
  client: AdminClient,
  name: string,
  attributes: RoleAttributes,
  password: string | null,
  changes: BootstrapChanges,
): Promise<void> {
  const result = await client.query<RoleRow>(
    `select rolsuper, rolcanlogin, rolcreaterole, rolcreatedb, rolbypassrls, rolreplication, rolinherit
       from pg_catalog.pg_roles where rolname = $1`,
    [name],
  );
  const row = result.rows[0];
  const clause = attributeClause(attributes);
  if (row === undefined) {
    if (password === null) await execFormatted(client, `CREATE ROLE %I WITH ${clause}`, [name]);
    else await execFormatted(client, `CREATE ROLE %I WITH ${clause} PASSWORD %L`, [name, password]);
    changes.push(`created role ${name}`);
  } else if (!matches(row, attributes)) {
    await execFormatted(client, `ALTER ROLE %I WITH ${clause}`, [name]);
    changes.push(`corrected attributes of role ${name}`);
  }
}

async function ensureMembership(
  client: AdminClient,
  group: string,
  member: string,
  options: MembershipOptions,
  changes: BootstrapChanges,
): Promise<void> {
  const result = await client.query<{ inherit_option: boolean; set_option: boolean }>(
    `select m.inherit_option, m.set_option
       from pg_catalog.pg_auth_members m
       join pg_catalog.pg_roles g on g.oid = m.roleid
       join pg_catalog.pg_roles u on u.oid = m.member
      where g.rolname = $1 and u.rolname = $2`,
    [group, member],
  );
  const current = result.rows;
  const upToDate = current.every((row) => row.inherit_option === options.inherit && row.set_option === options.set);
  if (current.length > 0 && upToDate) return;
  const inherit = options.inherit ? "TRUE" : "FALSE";
  const set = options.set ? "TRUE" : "FALSE";
  await execFormatted(client, `GRANT %I TO %I WITH INHERIT ${inherit}, SET ${set}`, [group, member]);
  changes.push(`granted ${group} to ${member}`);
}

/**
 * Phase 1, before migrations: the `migrator` group (NOLOGIN, CREATEROLE so migrations can create the app groups),
 * the four LOGIN roles, `crm_migrate` → `migrator` membership (SET only, no inheritance, so every object it creates
 * is owned by `migrator`), CREATE on the database and ownership of schema `public` for `migrator`.
 */
export async function prepareRoles(client: AdminClient, plan: BootstrapPlan): Promise<BootstrapChanges> {
  const changes: BootstrapChanges = [];
  await ensureRole(client, MIGRATOR_ROLE, { login: false, createRole: true }, null, changes);
  for (const spec of plan.logins) {
    await ensureRole(client, spec.login, { login: true, createRole: false }, spec.password, changes);
  }
  const migrateLogin = plan.logins.find((spec) => spec.group === MIGRATOR_ROLE);
  if (migrateLogin !== undefined) {
    await ensureMembership(client, MIGRATOR_ROLE, migrateLogin.login, { inherit: false, set: true }, changes);
  }

  const dbPrivilege = await client.query<{ allowed: boolean }>(
    "select pg_catalog.has_database_privilege($1, $2, 'CREATE') as allowed",
    [MIGRATOR_ROLE, plan.database],
  );
  if (dbPrivilege.rows[0]?.allowed !== true) {
    await execFormatted(client, "GRANT CREATE ON DATABASE %I TO %I", [plan.database, MIGRATOR_ROLE]);
    changes.push(`granted CREATE on database ${plan.database} to ${MIGRATOR_ROLE}`);
  }
  const publicOwner = await client.query<{ owner: string }>(
    "select pg_catalog.pg_get_userbyid(nspowner) as owner from pg_catalog.pg_namespace where nspname = 'public'",
  );
  if (publicOwner.rows[0] !== undefined && publicOwner.rows[0].owner !== MIGRATOR_ROLE) {
    await execFormatted(client, "ALTER SCHEMA public OWNER TO %I", [MIGRATOR_ROLE]);
    changes.push(`schema public now owned by ${MIGRATOR_ROLE}`);
  }
  return changes;
}

/**
 * Phase 2, after migrations created the app groups: each app LOGIN role inherits its group's privileges
 * (INHERIT TRUE) but cannot `SET ROLE` to it (SET FALSE).
 */
export async function grantAppMemberships(client: AdminClient, plan: BootstrapPlan): Promise<BootstrapChanges> {
  const changes: BootstrapChanges = [];
  const appGroups = new Set([GROUP_ROLE.staff, GROUP_ROLE.public, GROUP_ROLE.worker]);
  for (const spec of plan.logins) {
    if (!appGroups.has(spec.group)) continue;
    await ensureMembership(client, spec.group, spec.login, { inherit: true, set: false }, changes);
  }
  return changes;
}
