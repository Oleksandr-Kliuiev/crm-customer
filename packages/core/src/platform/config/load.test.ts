import { describe, expect, it } from "vitest";
import { ConfigError } from "../errors.ts";
import { type Env, loadConfig } from "./load.ts";

const localBase: Env = {
  APP_ENV: "local",
  BLOB_ACCOUNT_URL: "http://127.0.0.1:10000/devstoreaccount1",
};

const azureBase: Env = {
  APP_ENV: "prod",
  PGHOST: "crm-pg.postgres.database.azure.com",
  PGDATABASE: "crm",
  PGUSER: "id-staff",
  AZURE_CLIENT_ID: "00000000-0000-0000-0000-00000000000a",
  BLOB_ACCOUNT_URL: "https://crmstorage.blob.core.windows.net/",
};

const staffAuth: Env = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "https://crm.example.no",
  ENTRA_TENANT_ID: "00000000-0000-0000-0000-000000000001",
  ENTRA_CLIENT_ID: "00000000-0000-0000-0000-000000000002",
  ENTRA_CLIENT_SECRET: "placeholder-secret-value",
};

function issuesOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    if (error instanceof ConfigError) return error.issues.map((issue) => issue.variable);
    throw error;
  }
  throw new Error("expected ConfigError");
}

describe("loadConfig", () => {
  it("loads a local worker config with the per-app database URL and pool size", () => {
    const config = loadConfig("worker", {
      ...localBase,
      DATABASE_URL_WORKER: "postgres://crm_worker:pw@localhost:5432/crm",
    });
    expect(config).toMatchObject({
      app: "worker",
      appEnv: "local",
      logLevel: "info",
      appInsightsConnectionString: null,
      database: { kind: "url", poolMax: 4 },
      blobAccountUrl: "http://127.0.0.1:10000/devstoreaccount1",
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it("uses Entra token authentication in Azure", () => {
    const config = loadConfig("staff", { ...azureBase, ...staffAuth });
    expect(config.database).toEqual({
      kind: "entra",
      host: "crm-pg.postgres.database.azure.com",
      database: "crm",
      user: "id-staff",
      managedIdentityClientId: "00000000-0000-0000-0000-00000000000a",
      poolMax: 5,
    });
    expect(config.blobAccountUrl).toBe("https://crmstorage.blob.core.windows.net");
    expect(config.auth?.tenantId).toBe("00000000-0000-0000-0000-000000000001");
  });

  it("rejects password URLs outside local", () => {
    const env = { ...azureBase, ...staffAuth, DATABASE_URL_STAFF: "postgres://u:p@h/db" };
    expect(issuesOf(() => loadConfig("staff", env))).toContain("DATABASE_URL_STAFF");
  });

  it("does not read another app's database URL", () => {
    const env = { ...localBase, DATABASE_URL_STAFF: "postgres://u:p@h/db" };
    expect(issuesOf(() => loadConfig("public", { ...env, PUBLIC_FRAME_ANCESTORS: "'self'" }))).toContain(
      "PGHOST, PGDATABASE, PGUSER, AZURE_CLIENT_ID",
    );
  });

  it("reports every invalid variable at once without echoing values", () => {
    const secretLike = "postgres-password-should-not-leak";
    try {
      loadConfig("staff", { APP_ENV: "staging", LOG_LEVEL: "loud", DATABASE_URL_STAFF: secretLike });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      const configError = error as ConfigError;
      expect(configError.issues.map((issue) => issue.variable)).toEqual(
        expect.arrayContaining(["APP_ENV", "LOG_LEVEL", "DATABASE_URL_STAFF", "BLOB_ACCOUNT_URL"]),
      );
      expect(configError.message).not.toContain(secretLike);
      expect(configError.message).not.toContain("staging");
    }
  });

  it("allows staff without Entra locally but requires all auth variables once one is set", () => {
    const env = { ...localBase, DATABASE_URL_STAFF: "postgres://u:p@localhost/crm" };
    expect(loadConfig("staff", env).auth).toBeNull();
    expect(issuesOf(() => loadConfig("staff", { ...env, ENTRA_TENANT_ID: staffAuth["ENTRA_TENANT_ID"] }))).toEqual([
      "BETTER_AUTH_SECRET, BETTER_AUTH_URL, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET",
    ]);
  });

  it("requires staff auth in test and prod, with https in prod", () => {
    expect(issuesOf(() => loadConfig("staff", azureBase))).toHaveLength(1);
    const httpAuth = { ...azureBase, ...staffAuth, BETTER_AUTH_URL: "http://crm.example.no" };
    expect(issuesOf(() => loadConfig("staff", httpAuth))).toEqual(["BETTER_AUTH_URL"]);
  });

  it("signs in through Entra ID unless a local mock authority is configured", () => {
    expect(loadConfig("staff", { ...azureBase, ...staffAuth }).auth?.authority).toBe(
      "https://login.microsoftonline.com",
    );
    const local = { ...localBase, DATABASE_URL_STAFF: "postgres://u:p@localhost/crm", ...staffAuth };
    const mock = { ...local, ENTRA_AUTHORITY: "http://localhost:3900/" };
    expect(loadConfig("staff", mock).auth?.authority).toBe("http://localhost:3900");
  });

  // Invariant 8: the test sign-in provider is off in prod (and in the Azure test environment).
  it.each(["test", "prod"])("rejects the mock sign-in provider and the example secret with APP_ENV=%s", (appEnv) => {
    const env = { ...azureBase, ...staffAuth, APP_ENV: appEnv };
    expect(issuesOf(() => loadConfig("staff", { ...env, ENTRA_AUTHORITY: "http://localhost:3900" }))).toEqual([
      "ENTRA_AUTHORITY",
    ]);
    const exampleSecret = { ...env, BETTER_AUTH_SECRET: "local-only-better-auth-secret-not-for-azure-0000" };
    expect(issuesOf(() => loadConfig("staff", exampleSecret))).toEqual(["BETTER_AUTH_SECRET"]);
  });

  it("uses the fake Graph adapter only locally", () => {
    const local = { ...localBase, DATABASE_URL_WORKER: "postgres://w:pw@localhost/crm" };
    expect(loadConfig("worker", local).graphAdapter).toBe("entra");
    expect(loadConfig("worker", { ...local, GRAPH_ADAPTER: "fake" }).graphAdapter).toBe("fake");
    expect(issuesOf(() => loadConfig("worker", { ...azureBase, GRAPH_ADAPTER: "fake" }))).toEqual(["GRAPH_ADAPTER"]);
  });

  it("rejects a short auth secret", () => {
    const env = { ...azureBase, ...staffAuth, BETTER_AUTH_SECRET: "short" };
    expect(issuesOf(() => loadConfig("staff", env))).toEqual(["BETTER_AUTH_SECRET"]);
  });

  it("treats empty strings as unset", () => {
    const config = loadConfig("migrate", {
      APP_ENV: "local",
      LOG_LEVEL: "",
      APPLICATIONINSIGHTS_CONNECTION_STRING: "",
      DATABASE_URL_MIGRATE: "postgres://migrate:pw@localhost/crm",
    });
    expect(config).toMatchObject({ app: "migrate", logLevel: "info", appInsightsConnectionString: null });
    expect(config).not.toHaveProperty("blobAccountUrl");
  });

  describe("public frame ancestors", () => {
    const publicEnv = { ...localBase, DATABASE_URL_PUBLIC: "postgres://p:pw@localhost/crm" };

    it("parses a list of origins", () => {
      const config = loadConfig("public", {
        ...publicEnv,
        PUBLIC_FRAME_ANCESTORS: "https://www.example.no, https://*.squarespace.com self",
      });
      expect(config.frameAncestors).toEqual(["https://www.example.no", "https://*.squarespace.com", "'self'"]);
    });

    it("is required for the public app", () => {
      expect(issuesOf(() => loadConfig("public", publicEnv))).toEqual(["PUBLIC_FRAME_ANCESTORS"]);
    });

    it.each([
      ["directive injection", "https://a.no; script-src *"],
      ["a path", "https://a.no/page"],
      ["a wildcard source", "*"],
      ["'none' mixed with origins", "'none' https://a.no"],
    ])("rejects %s", (_label, value) => {
      expect(issuesOf(() => loadConfig("public", { ...publicEnv, PUBLIC_FRAME_ANCESTORS: value }))).toEqual([
        "PUBLIC_FRAME_ANCESTORS",
      ]);
    });

    it("requires https outside local", () => {
      const env = { ...azureBase, PUBLIC_FRAME_ANCESTORS: "http://www.example.no" };
      expect(issuesOf(() => loadConfig("public", env))).toEqual(["PUBLIC_FRAME_ANCESTORS"]);
    });
  });
});
