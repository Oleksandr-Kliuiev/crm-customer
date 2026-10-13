import { createHash, randomBytes } from "node:crypto";
import { createLogger } from "@crm/core/platform";
import { createIdentityAuth, type IdentityAuth, type IdentityAuthSettings } from "@crm/core/identity";
import { createDb, type DatabaseHandle } from "@crm/db";
import { type ClientCertificatePem, loadClientCertificate } from "@crm/integrations/entra";
import { startTestDatabase, type TestDatabase } from "@crm/db/testing";
import { callbackUrl, type MockOidc, startMockOidc } from "@crm/oidc-mock";

/**
 * Integration harness for sign-in: a migrated PostgreSQL 18 (Testcontainers), the mock Entra ID provider and the
 * identity module's Better Auth instance over the staff pool (role app_staff). Requests go straight to the auth
 * handler as `Request` objects; a tiny cookie jar plays the browser.
 */
export const BASE_URL = "http://localhost:3999";
export const SECRET = "integration-test-secret-0123456789abcdef";
export const CLIENT_SECRET = "integration-mock-client-secret";

export interface AuthHarness {
  readonly db: TestDatabase;
  readonly staff: DatabaseHandle;
  readonly mock: MockOidc;
  readonly auth: IdentityAuth;
  readonly settings: IdentityAuthSettings;
  stop(): Promise<void>;
}

/** With `certificate`, crm-staff authenticates with `private_key_jwt` (D24) instead of the local client secret. */
export async function startAuthHarness(options: { certificate?: ClientCertificatePem } = {}): Promise<AuthHarness> {
  const { certificate } = options;
  const [db, mock] = await Promise.all([
    startTestDatabase(),
    startMockOidc({
      ...(certificate === undefined
        ? { clientSecret: CLIENT_SECRET }
        : { clientCertificatePem: certificate.certificatePem }),
      redirectUris: [callbackUrl(BASE_URL)],
    }),
  ]);
  const logger = createLogger({ level: "silent", service: "staff" });
  const staff = createDb({ url: db.urls.staff, poolMax: 5 }, { applicationName: "crm-int-staff", logger });
  const settings: IdentityAuthSettings = {
    db: staff.db,
    logger,
    secret: SECRET,
    baseUrl: BASE_URL,
    tenantId: mock.tenantId,
    clientId: mock.clientId,
    credential:
      certificate === undefined
        ? { kind: "secret", clientSecret: CLIENT_SECRET }
        : { kind: "certificate", certificate: loadClientCertificate(certificate) },
    authority: mock.authority,
  };
  return {
    db,
    staff,
    mock,
    auth: createIdentityAuth(settings),
    settings,
    async stop() {
      await staff.close();
      await mock.stop();
      await db.stop();
    },
  };
}

/** `name=value` pairs from Set-Cookie headers, merged into a Cookie header (expired cookies removed). */
export class CookieJar {
  readonly #cookies = new Map<string, string>();

  store(response: Response): void {
    for (const line of response.headers.getSetCookie()) {
      const [pair = ""] = line.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (value === "" || /max-age=0/i.test(line)) this.#cookies.delete(name);
      else this.#cookies.set(name, value);
    }
  }

  header(): string {
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  get(name: string): string | undefined {
    return this.#cookies.get(name);
  }
}

export const CLIENT_HEADERS = { "x-forwarded-for": "203.0.113.7", "user-agent": "IntegrationBrowser/1.0" };

export interface SignInResult {
  readonly jar: CookieJar;
  /** Final redirect of the callback: the app (`/`) on success, `/sign-in?error=…` on failure. */
  readonly location: string;
}

/** Full authorization-code flow: start at /sign-in/social, pick a mock persona, return through the callback. */
export async function signIn(harness: AuthHarness, persona: string): Promise<SignInResult> {
  const jar = new CookieJar();
  const start = await harness.auth.handler(
    new Request(`${BASE_URL}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE_URL, ...CLIENT_HEADERS },
      body: JSON.stringify({ provider: "microsoft", callbackURL: "/", errorCallbackURL: "/sign-in" }),
    }),
  );
  if (start.status !== 200) throw new Error(`sign-in start failed: ${String(start.status)} ${await start.text()}`);
  jar.store(start);
  const { url } = (await start.json()) as { url: string };
  const authorize = new URL(url);
  authorize.searchParams.set("mock_persona", persona);
  const provider = await fetch(authorize, { redirect: "manual" });
  const callback = provider.headers.get("location");
  if (provider.status !== 302 || callback === null) throw new Error(`mock authorize failed: ${String(provider.status)}`);
  const result = await harness.auth.handler(
    new Request(callback, { headers: { cookie: jar.header(), ...CLIENT_HEADERS } }),
  );
  jar.store(result);
  return { jar, location: result.headers.get("location") ?? "" };
}

export function headersOf(jar: CookieJar): Headers {
  return new Headers({ cookie: jar.header(), ...CLIENT_HEADERS });
}

/**
 * A genuine, correctly signed mock Entra ID token for `persona`, obtained outside Better Auth (own PKCE pair, own
 * code exchange). Used to prove that an ID token alone never mints a session (backlog item 1).
 */
export async function mintIdToken(harness: AuthHarness, persona: string, nonce?: string): Promise<string> {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const redirectUri = callbackUrl(BASE_URL);
  const base = `${harness.mock.authority}/${harness.mock.tenantId}/oauth2/v2.0`;
  const authorize = new URL(`${base}/authorize`);
  for (const [name, value] of Object.entries({
    client_id: harness.mock.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile email",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "int-test",
    mock_persona: persona,
    ...(nonce === undefined ? {} : { nonce }),
  })) {
    authorize.searchParams.set(name, value);
  }
  const redirect = await fetch(authorize, { redirect: "manual" });
  const code = new URL(redirect.headers.get("location") ?? "").searchParams.get("code") ?? "";
  const exchange = await fetch(`${base}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      client_id: harness.mock.clientId,
      client_secret: CLIENT_SECRET,
    }),
  });
  if (!exchange.ok) throw new Error(`mock token exchange failed: ${String(exchange.status)}`);
  return ((await exchange.json()) as { id_token: string }).id_token;
}
