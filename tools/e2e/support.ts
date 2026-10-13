/// <reference lib="dom" />
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Shared E2E checks. Focus outline (tokens.md §10): after keyboard focus the element has a solid 2px outline in the
 * resolved `--color-ring` of its theme, offset +2px (`focus-ring`) or -2px (`focus-ring-inset`, `item-highlight`).
 * The offset and colour tell the component utilities apart from the global `:focus-visible` safety net.
 */
export async function expectFocusOutline(locator: Locator, offset: "2px" | "-2px" = "2px"): Promise<void> {
  await expect(locator).toBeFocused();
  const outline = await locator.evaluate((element) => {
    const style = window.getComputedStyle(element);
    const probe = document.createElement("span");
    probe.style.color = "var(--color-ring)";
    (element.parentElement ?? document.body).append(probe);
    const ring = window.getComputedStyle(probe).color;
    probe.remove();
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
      colorIsRing: style.outlineColor === ring,
    };
  });
  expect(outline).toEqual({ style: "solid", width: "2px", offset, colorIsRing: true });
}

/** Asserts a pointer target of at least `min`×`min` CSS px (design-system §9.2). */
export async function expectTargetSize(locator: Locator, min: number): Promise<void> {
  const box = await locator.boundingBox();
  expect(box, `${locator.toString()} is not rendered`).not.toBeNull();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(min);
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(min);
}

/** Presses Tab until `locator` has focus (at most `limit` times); fails otherwise. */
export async function tabTo(page: Page, locator: Locator, limit = 10): Promise<void> {
  for (let step = 0; step < limit; step += 1) {
    await page.keyboard.press("Tab");
    if (await locator.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`no keyboard focus on ${locator.toString()} after ${String(limit)} Tab presses`);
}

/** Collects CSP violations reported by the page (a script without the nonce would be one). */
export function collectCspViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}

/** `<html>` attributes after hydration. */
export function htmlAttribute(page: Page, name: string): Promise<string | null> {
  return page.evaluate((attribute) => document.documentElement.getAttribute(attribute), name);
}
