import { expect, test } from "@playwright/test";
import { collectCspViolations, expectFocusOutline, htmlAttribute, tabTo } from "../../../tools/e2e/support.ts";
import en from "../messages/en.json" with { type: "json" };
import sharedEn from "@crm/ui/messages/en.json" with { type: "json" };
import sharedNb from "@crm/ui/messages/nb.json" with { type: "json" };

// Staff shell on the sign-in page (no session needed): focus visibility, server-rendered theme and language from
// cookies, switching without reload. Signed-in flows through the mock Entra ID: access.spec.ts, admin.spec.ts, a11y.spec.ts.

for (const theme of ["light", "dark"] as const) {
  test(`keyboard focus is a 2px ring outline on a link, a Button and a DropdownMenu item (${theme})`, async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: "crm_theme", value: theme, url: baseURL ?? "" }]);
    const violations = collectCspViolations(page);
    await page.goto("/sign-in");
    expect(await htmlAttribute(page, "data-theme")).toBe(theme);
    const skipLink = page.getByRole("link", { name: sharedNb.common.skipToContent });
    await tabTo(page, skipLink);
    await expectFocusOutline(skipLink);

    const themeButton = page.getByRole("button", { name: sharedNb.common.theme.label });
    await tabTo(page, themeButton);
    await expectFocusOutline(themeButton);

    await page.keyboard.press("Enter");
    const firstItem = page.getByRole("menuitemradio").first();
    await expect(firstItem).toBeVisible();
    await page.keyboard.press("ArrowDown");
    const highlighted = page.locator("[role=menuitemradio][data-highlighted]");
    await expect(highlighted).toHaveCount(1);
    await expectFocusOutline(highlighted, "-2px");
    await page.keyboard.press("Escape");
    await expect(themeButton).toBeFocused();
    expect(violations).toEqual([]);
  });
}

test("the server renders lang and data-theme from the cookies", async ({ page, context, baseURL }) => {
  await context.addCookies([
    { name: "crm_locale", value: "en", url: baseURL ?? "" },
    { name: "crm_theme", value: "dark", url: baseURL ?? "" },
  ]);
  const response = await page.request.get("/sign-in");
  const html = await response.text();
  expect(html).toMatch(/<html[^>]*\slang="en-GB"/);
  expect(html).toMatch(/<html[^>]*\sdata-theme="dark"/);
  await page.goto("/sign-in");
  expect(await htmlAttribute(page, "data-theme")).toBe("dark");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.signIn.title);
});

test("choosing Dark applies at once and survives a reload (cookie, no storage)", async ({ page, context }) => {
  await page.goto("/sign-in");
  expect(await htmlAttribute(page, "data-theme")).toBe("system");
  await page.getByRole("button", { name: sharedNb.common.theme.label }).click();
  await page.getByRole("menuitemradio", { name: sharedNb.common.theme.dark }).click();
  expect(await htmlAttribute(page, "data-theme")).toBe("dark");
  const background = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
  expect(background).not.toBe("rgb(255, 255, 255)");
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "crm_theme")).toMatchObject({ value: "dark", sameSite: "Lax" });
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
  await page.reload();
  expect(await htmlAttribute(page, "data-theme")).toBe("dark");
});

test("switching to English re-renders the page as en-GB and keeps the choice", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: new RegExp(sharedNb.common.locale.label) }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.signIn.title);
  await expect.poll(() => htmlAttribute(page, "lang")).toBe("en-GB");
  await page.reload();
  await expect(page.getByRole("link", { name: sharedEn.common.skipToContent })).toBeAttached();
  expect(await htmlAttribute(page, "lang")).toBe("en-GB");
});
