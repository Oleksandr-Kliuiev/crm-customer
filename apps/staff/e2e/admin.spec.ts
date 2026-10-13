import { expect, test } from "@playwright/test";
import en from "../messages/en.json" with { type: "json" };
import nb from "../messages/nb.json" with { type: "json" };
import sharedEn from "@crm/ui/messages/en.json" with { type: "json" };
import sharedNb from "@crm/ui/messages/nb.json" with { type: "json" };
import { LOCALE_SWITCHER, REVOKE_TARGET, SIGN_OUT_USER } from "./support/personas.ts";
import { signInThroughMock, storageStateOf } from "./support/session.ts";

// Admin flows: ending a user's sessions (confirm dialog, design-system §6.1 class C), sign-out, and that sign-in,
// sign-out and revocation all reach the audit log; the stored UI language of a signed-in user.

const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);

test("an admin ends every session of a user after confirming; the user is signed out and it is audited", async ({
  browser,
}) => {
  const target = await browser.newContext();
  const targetPage = await target.newPage();
  await signInThroughMock(targetPage, REVOKE_TARGET.key);
  await expect(targetPage.getByRole("heading", { level: 1 })).toHaveText(nb.home.title);

  const admin = await browser.newContext({ storageState: storageStateOf("admin") });
  const page = await admin.newPage();
  await page.goto("/admin/users");
  const button = page.getByRole("button", { name: fill(nb.admin.users.revoke.buttonLabel, { name: REVOKE_TARGET.name }) });
  await button.click();
  const dialog = page.getByRole("dialog", { name: fill(nb.admin.users.revoke.title, { name: REVOKE_TARGET.name }) });
  await expect(dialog).toBeVisible();
  // The safe choice has the initial focus; Esc closes and focus returns to the button.
  await expect(dialog.getByRole("button", { name: nb.admin.users.revoke.cancel })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  // The confirm button names the result with the number of sessions (design-system §6.1 class C).
  await expect(dialog).toContainText(/\(\d+ aktive? økt(er)?\)/);
  await dialog.getByRole("button", { name: /^Avslutt \d+ økt(er)?$/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: REVOKE_TARGET.name })).toBeVisible();

  await targetPage.reload();
  await expect(targetPage).toHaveURL(/\/sign-in$/);

  await page.goto("/admin/audit?action=identity.sessions_revoked");
  const row = page.getByRole("row").filter({ hasText: REVOKE_TARGET.name });
  await expect(row.first()).toBeVisible();
  await expect(row.first()).toContainText("Ada Administrator");
  await expect(row.first()).toContainText(nb.admin.audit.actions.identity_sessions_revoked);
  await target.close();
  await admin.close();
});

test("signing out ends the session and both sign-in and sign-out are in the audit log", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInThroughMock(page, SIGN_OUT_USER.key);
  await page.getByRole("button", { name: fill(nb.shell.user.label, { name: SIGN_OUT_USER.name }) }).click();
  await page.getByRole("menuitem", { name: nb.signOut.label }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await context.close();

  const admin = await browser.newContext({ storageState: storageStateOf("admin") });
  const adminPage = await admin.newPage();
  for (const action of ["identity_sign_in", "identity_sign_out"] as const) {
    await adminPage.goto(`/admin/audit?action=${action.replace("_", ".")}`);
    const row = adminPage.getByRole("row").filter({ hasText: SIGN_OUT_USER.name });
    await expect(row.first()).toContainText(nb.admin.audit.actions[action]);
  }
  // Filters live in the URL: the form shows the active filter and "Nullstill filtre" clears it.
  await expect(adminPage.getByLabel(nb.admin.audit.filters.action)).toHaveValue("identity.sign_out");
  await adminPage.getByRole("link", { name: nb.admin.audit.filters.clear }).click();
  await expect(adminPage).toHaveURL(/\/admin\/audit$/);
  await admin.close();
});

test("a signed-in user's language choice is stored on the account, not only on the device", async ({ browser }) => {
  const first = await browser.newContext();
  const page = await first.newPage();
  await signInThroughMock(page, LOCALE_SWITCHER.key);
  await page.getByRole("button", { name: new RegExp(`^(${sharedNb.common.locale.label}|${sharedEn.common.locale.label}) `) }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.home.title);
  const state = await first.storageState();
  await first.close();

  // A new device: same session cookie, Norwegian browser, no crm_locale cookie.
  const second = await browser.newContext({
    locale: "nb-NO",
    storageState: { ...state, cookies: state.cookies.filter((cookie) => cookie.name !== "crm_locale") },
  });
  const other = await second.newPage();
  await other.goto("/");
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(en.home.title);
  await expect(other.locator("html")).toHaveAttribute("lang", "en-GB");
  await second.close();
});
