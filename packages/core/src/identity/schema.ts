import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { pii } from "../platform/index.ts";

/**
 * Identity tables (S1-contracts §1.1). Better Auth reads and writes them through its Drizzle adapter with renamed
 * models and fields (auth/options.ts); the TypeScript keys below are the Better Auth field names.
 * Grants: migration 0003_identity (contracts §2).
 */
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    entraOid: uuid("entra_oid").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    /** `email` claim, else `preferred_username`; lowercase. */
    email: pii(text("email").notNull()),
    /** Required by Better Auth; Entra e-mail is not treated as verified and nothing depends on it. */
    emailVerified: boolean("email_verified").notNull().default(false),
    displayName: pii(text("display_name").notNull()),
    /** Required by Better Auth's user model; profile photos are never stored (CHECK keeps it NULL). */
    image: text("image"),
    roles: text("roles").array().notNull().default(sql`'{}'::text[]`),
    isGuest: boolean("is_guest").notNull(),
    active: boolean("active").notNull().default(true),
    /** UI language (design-system §10.1): `nb`, `en` or NULL = automatic. */
    locale: text("locale"),
    rolesSyncedAt: timestamp("roles_synced_at", { withTimezone: true }).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    /**
     * Set by roles.sync when the user loses every app assignment, cleared when one comes back. Departed staff are
     * anonymized `staff.departed.keep_for` after this moment (privacy.anonymize_user).
     */
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("users_tenant_oid_key").on(table.tenantId, table.entraOid),
    uniqueIndex("users_tenant_email_key").on(table.tenantId, table.email),
    check("users_roles_known", sql`${table.roles} <@ ARRAY['Admin','Advisor','Viewer','Jury']::text[]`),
    check("users_image_unused", sql`${table.image} IS NULL`),
    check("users_locale_known", sql`${table.locale} IS NULL OR ${table.locale} IN ('nb', 'en')`),
    check("users_deactivated_inactive", sql`${table.deactivatedAt} IS NULL OR NOT ${table.active}`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    /** Absolute: created_at + 8 h, never extended (contracts §4). */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Keyed HMAC-SHA-256 of the client IP and User-Agent (auth/fingerprint.ts); raw values are never stored. */
    ipHash: pii(text("ip_hash")),
    userAgentHash: pii(text("user_agent_hash")),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("sessions_token_key").on(table.token),
    index("sessions_user_id_idx").on(table.userId),
    check("sessions_ip_hash_format", sql`${table.ipHash} IS NULL OR ${table.ipHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "sessions_user_agent_hash_format",
      sql`${table.userAgentHash} IS NULL OR ${table.userAgentHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    /** Entra `oid` (Better Auth's Microsoft provider account subject). */
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Better Auth's account model; provider tokens and passwords are never stored (hook + CHECK below).
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("accounts_provider_account_key").on(table.providerId, table.accountId),
    index("accounts_user_id_idx").on(table.userId),
    check(
      "accounts_no_secrets",
      sql`${table.accessToken} IS NULL AND ${table.refreshToken} IS NULL AND ${table.idToken} IS NULL AND ${table.password} IS NULL`,
    ),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/** Schema object for the Better Auth Drizzle adapter (keys = model names). */
export const identitySchema = { users, sessions, accounts, verifications } as const;
