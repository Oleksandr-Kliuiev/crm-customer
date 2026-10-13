import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import nb from "../messages/nb.json" with { type: "json" };
import { expectFocusOutline, tabTo } from "../../../tools/e2e/support.ts";
import { type SignedIn, storageStateOf } from "./support/session.ts";

// design-system §9.4: axe with the WCAG 2.0/2.1/2.2 A and AA tags on the S1.2 pages in {nb, en} × {light, dark};
// serious and critical violations fail. Plus the visible 2px focus outline on the new shell controls.

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoSeriousViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const blocking = violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({ id: violation.id, impact: violation.impact, targets: violation.nodes.map((node) => node.target) }));
  expect(blocking).toEqual([]);
}

const PAGES: readonly { readonly path: string; readonly as: SignedIn | null }[] = [
  { path: "/sign-in", as: null },
  { path: "/", as: "advisor" },
  { path: "/admin/users", as: "admin" },
  { path: "/admin/audit", as: "admin" },
  { path: "/jury", as: "jury" },
  { path: "/no-access?action=admin.users.view", as: "viewer" },
];

for (const { path, as } of PAGES) {
  for (const [locale, theme] of [
    ["nb", "light"],
    ["en", "dark"],
  ] as const) {
    test(`${path} as ${as ?? "anonymous"} (${locale}, ${theme}) has no serious or critical axe violations`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({
        ...(as === null ? {} : { storageState: storageStateOf(as) }),
        locale: locale === "nb" ? "nb-NO" : "en-GB",
      });
      await context.addCookies([
        { name: "crm_theme", value: theme, url: baseURL ?? "" },
        { name: "crm_locale", value: locale, url: baseURL ?? "" },
      ]);
      const page = await context.newPage();
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expectNoSeriousViolations(page);
      await context.close();
    });
  }
}

test.describe("focus and small screens", () => {
  test.use({ storageState: storageStateOf("admin") });

  test("sidebar links, the user menu and table controls show the focus outline", async ({ page }) => {
    await page.goto("/admin/users");
    const today = page.getByRole("navigation", { name: nb.shell.nav.label }).getByRole("link", { name: nb.shell.nav.today });
    await tabTo(page, today, 5);
    await expectFocusOutline(today, "-2px");
    const userMenu = page.getByRole("button", { name: nb.shell.user.label.replace("{name}", "Ada Administrator") });
    await tabTo(page, userMenu, 25);
    await expectFocusOutline(userMenu);
    const region = page.getByRole("region", { name: nb.admin.users.title });
    await tabTo(page, region, 10);
    await expectFocusOutline(region, "-2px");
    const revoke = page.getByRole("button", { name: nb.admin.users.revoke.buttonLabel.replace("{name}", "Ada Administrator") });
    await tabTo(page, revoke, 10);
    await expectFocusOutline(revoke);
  });

  test("at 320px the navigation moves into the Meny disclosure without horizontal page scroll", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: nb.shell.nav.label })).toBeHidden();
    const toggle = page.getByText(nb.shell.menu.open);
    const menu = page.getByRole("navigation", { name: nb.shell.nav.label });
    // Esc closes the menu and returns focus to the toggle (design-system §3.4).
    await toggle.click();
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();
    // Choosing a page closes it, so it never covers the next page.
    await toggle.click();
    await menu.getByRole("link", { name: nb.shell.nav.admin }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.admin.users.title);
    await expect(menu).toBeHidden();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await expectNoSeriousViolations(page);
  });
});

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test.describe("jury frame at 320px for a staff member who also reviews", () => {
  test.use({ storageState: storageStateOf("advisor-jury") });

  for (const locale of ["nb", "en"] as const) {
    test(`fits without horizontal scroll and keeps 44px targets (${locale})`, async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: "crm_locale", value: locale, url: baseURL ?? "" }]);
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto("/jury");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      const sizes = await page
        .locator("header")
        .first()
        .locator("a, button")
        .evaluateAll((elements) =>
          elements.map((element) => {
            const { width, height, right } = element.getBoundingClientRect();
            return { width, height, right };
          }),
        );
      expect(sizes.length).toBeGreaterThanOrEqual(4);
      for (const size of sizes) {
        expect(size.height).toBeGreaterThanOrEqual(44);
        expect(size.width).toBeGreaterThanOrEqual(44);
        expect(size.right).toBeLessThanOrEqual(320);
      }
    });
  }
});
