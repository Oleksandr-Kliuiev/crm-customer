import { test as setup } from "@playwright/test";
import { SIGNED_IN, signInThroughMock, storageStateOf } from "./support/session.ts";

// One real sign-in per persona through the mock Entra ID; the specs reuse the stored cookies, which keeps the
// number of sign-ins below Better Auth's sign-in rate limit (30 per minute per client).
for (const key of SIGNED_IN) {
  setup(`sign in as ${key}`, async ({ page }) => {
    await signInThroughMock(page, key);
    await page.context().storageState({ path: storageStateOf(key) });
  });
}
