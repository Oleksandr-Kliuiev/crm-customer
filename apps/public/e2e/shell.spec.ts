import { expect, test } from "@playwright/test";
import { collectCspViolations, expectFocusOutline, expectTargetSize, htmlAttribute, tabTo } from "../../../tools/e2e/support.ts";
import en from "../messages/en.json" with { type: "json" };
import sharedEn from "@crm/ui/messages/en.json" with { type: "json" };
import nb from "../messages/nb.json" with { type: "json" };
import sharedNb from "@crm/ui/messages/nb.json" with { type: "json" };

// Public shell: language from the URL, theme from ?theme, no cookies; focus visibility and 44 px targets.

test("/en/…?theme=dark renders lang=en-GB and data-theme=dark on the server, without cookies", async ({
  page,
  context,
}) => {
  const violations = collectCspViolations(page);
  const response = await page.request.get("/en?theme=dark");
  const html = await response.text();
  expect(html).toMatch(/<html[^>]*\slang="en-GB"/);
  expect(html).toMatch(/<html[^>]*\sdata-theme="dark"/);
  await page.goto("/en?theme=dark");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.home.title);
  expect(await htmlAttribute(page, "data-theme")).toBe("dark");
  expect(await context.cookies()).toEqual([]);
  expect(violations).toEqual([]);
});

test("the theme toggle keeps its choice in ?theme, not in storage or cookies", async ({ page, context }) => {
  await page.goto("/nb");
  await page.getByRole("button", { name: sharedNb.common.theme.label }).click();
  await page.getByRole("menuitemradio", { name: sharedNb.common.theme.dark }).click();
  expect(await htmlAttribute(page, "data-theme")).toBe("dark");
  await expect(page).toHaveURL(/\/nb\?theme=dark$/);
  await page.reload();
  expect(await htmlAttribute(page, "data-theme")).toBe("dark");
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
});

test("keyboard focus is a solid 2px outline on links and buttons of the 404 page", async ({ page }) => {
  const violations = collectCspViolations(page);
  const response = await page.goto("/en/unknown?theme=dark");
  expect(response?.status()).toBe(404);
  expect(await htmlAttribute(page, "lang")).toBe("en-GB");
  const skipLink = page.getByRole("link", { name: sharedEn.common.skipToContent });
  await tabTo(page, skipLink);
  await expectFocusOutline(skipLink);
  const back = page.getByRole("link", { name: en.notFound.back });
  await tabTo(page, back);
  await expectFocusOutline(back);
  await expect(back).toHaveAttribute("href", "/en?theme=dark");
  expect(violations).toEqual([]);
});

test("public pointer targets are at least 44×44 px (header menus and the 404 link)", async ({ page }) => {
  await page.goto("/en/unknown?theme=light");
  await expectTargetSize(page.getByRole("button", { name: sharedEn.common.theme.label }), 44);
  await expectTargetSize(page.getByRole("button", { name: new RegExp(sharedEn.common.locale.label) }), 44);
  await expectTargetSize(page.getByRole("link", { name: en.notFound.back }), 44);
});

test("switching language keeps the page and the theme query", async ({ page }) => {
  await page.goto("/nb?theme=dark");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(nb.home.title);
  // WCAG 2.5.3 Label in Name: the accessible name contains the visible code.
  await page.getByRole("button", { name: `${sharedNb.common.locale.label} nb`, exact: true }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\?theme=dark$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.home.title);
  expect(await htmlAttribute(page, "lang")).toBe("en-GB");
});
