import { authenticate } from "@crm/core/identity";
import { createClientAssertionSigner, loadClientCertificate } from "@crm/integrations/entra";
import { createTestCertificate } from "@crm/integrations/entra/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type AuthHarness, headersOf, signIn, startAuthHarness } from "./support/auth-harness.ts";

// D24 / S1.3 §6 check 6: staff signs in with the crm-staff certificate (Better Auth `clientAssertion` with the
// project's signer), and the mock refuses everything else for that client.
let harness: AuthHarness;
const certificate = createTestCertificate();

beforeAll(async () => {
  harness = await startAuthHarness({ certificate });
}, 120_000);
afterAll(async () => {
  await harness.stop();
});

describe("sign-in with private_key_jwt", () => {
  it("completes the authorization code flow and creates a session", async () => {
    const { jar, location } = await signIn(harness, "admin");
    expect(location).toBe("/");
    const current = await authenticate({ auth: harness.auth, db: harness.staff.db }, headersOf(jar));
    expect(current?.roles).toEqual(["Admin"]);
  });

  it("is refused by the provider when the assertion comes from another certificate", async () => {
    const foreign = createClientAssertionSigner(loadClientCertificate(createTestCertificate()));
    const response = await fetch(harness.mock.tokenEndpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: harness.mock.clientId,
        code: "irrelevant",
        client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        client_assertion: await foreign({ clientId: harness.mock.clientId, tokenEndpoint: harness.mock.tokenEndpoint }),
      }),
    });
    expect(response.status).toBe(401);
  });
});
