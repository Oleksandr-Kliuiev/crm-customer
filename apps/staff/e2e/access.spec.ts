import { expect, test } from "@playwright/test";
import nb from "../messages/nb.json" with { type: "json" };
import { signInThroughMock, storageStateOf } from "./support/session.ts";

// S1 access matrix in the browser (S1-foundation §3, S1.2): sign-in through the mock Entra ID for each role,
// admin pages only for Admin, the jury start page, and the return to the requested page after sign-in.

const mainNav = { name: nb.shell.nav.label };

test("without a session the page sends you to sign-in and back to the page afterwards", async ({ page }) => {
  await page.goto("/admin/audit?action=identity.sign_in");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin%2Faudit%3Faction%3Didentity\.sign_in$/);
  await signInThroughMock(page, "admin");
  await expect(page).toHaveURL(/\/admin\/audit\?action=identity\.sign_in$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.admin.audit.title);
});

test.describe("Admin", () => {
  test.use({ storageState: storageStateOf("admin") });

  test("opens I dag, the user list and the audit log; the sidebar shows Admin", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.home.title);
    const nav = page.getByRole("navigation", mainNav);
    await expect(nav.getByRole("link", { name: nb.shell.nav.today })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: nb.shell.nav.admin }).click();
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.admin.users.title);
    await expect(page.getByRole("cell", { name: "Ada Administrator", exact: true })).toBeVisible();
    await page.getByRole("link", { name: nb.admin.audit.title }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.admin.audit.title);
    await expect(page).toHaveTitle(`${nb.admin.audit.title} · ${nb.meta.title}`);
  });
});

for (const key of ["advisor", "viewer"] as const) {
  test.describe(key, () => {
    test.use({ storageState: storageStateOf(key) });

    test("works in I dag but is refused the admin pages", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.home.title);
      await expect(page.getByRole("navigation", mainNav).getByRole("link", { name: nb.shell.nav.admin })).toHaveCount(0);
      for (const [path, action] of [
        ["/admin/users", "admin.users.view"],
        ["/admin/audit", "admin.audit.view"],
        ["/admin", "admin.users.view"],
      ] as const) {
        await page.goto(path);
        await expect(page).toHaveURL(`/no-access?action=${action}`);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.noAccess.title);
        // One sentence from one message (design-system §10.2), the role list via Intl.ListFormat.
        await expect(page.getByText(`Du har ikke tilgang til denne siden. Krever rollen ${nb.roles.Admin}.`)).toBeVisible();
      }
    });
  });
}

test.describe("Jury member (B2B guest)", () => {
  test.use({ storageState: storageStateOf("jury") });

  test("starts on Mine vurderinger without the staff navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/jury$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.jury.title);
    await expect(page.getByText(nb.jury.empty)).toBeVisible();
    await expect(page.getByRole("navigation", mainNav)).toHaveCount(0);
    await expect(page.getByRole("link", { name: nb.shell.user.toCrm })).toHaveCount(0);
    // The workspace layout refuses jury guests for every (staff) path: back to their own start page, no shell.
    for (const path of ["/admin/users", "/admin/audit", "/"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/jury");
      await expect(page.getByRole("navigation", { name: nb.shell.nav.label })).toHaveCount(0);
    }
  });
});

test.describe("Advisor who is also a jury member", () => {
  test.use({ storageState: storageStateOf("advisor-jury") });

  test("reaches Mine vurderinger from the sidebar and returns with Til CRM", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", mainNav).getByRole("link", { name: nb.shell.nav.myReviews }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.jury.title);
    await page.getByRole("link", { name: nb.shell.user.toCrm }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.home.title);
  });
});

test("a user without an app role sees why there is no access", async ({ page }) => {
  await signInThroughMock(page, "no-role");
  await expect(page).toHaveURL(/\/no-access/);
  await expect(page.getByText(nb.noAccess.noRoles)).toBeVisible();
});
