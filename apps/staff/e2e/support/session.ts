import { expect, type Page } from "@playwright/test";
import nb from "../../messages/nb.json" with { type: "json" };
import { persona } from "./personas.ts";

/** Where `auth.setup.ts` keeps the signed-in browser state per persona (inside Playwright's output directory). */
export function storageStateOf(key: string): string {
  return `test-results/e2e-auth/${key}.json`;
}

/** Personas signed in once by the setup project and reused by the specs. */
export const SIGNED_IN = ["admin", "advisor", "viewer", "jury", "advisor-jury"] as const;
export type SignedIn = (typeof SIGNED_IN)[number];

/**
 * Signs in through the real flow: the Microsoft button → mock Entra ID account picker → callback. Starts from the
 * current page if it already is the sign-in page (e.g. after a redirect with `?next=`), otherwise opens /sign-in.
 */
export async function signInThroughMock(page: Page, key: string): Promise<void> {
  if (!new URL(page.url()).pathname.startsWith("/sign-in")) await page.goto("/sign-in");
  await page.getByRole("button", { name: nb.signIn.microsoft }).click();
  await expect(page.getByRole("heading", { name: "Mock Entra ID sign-in" })).toBeVisible();
  const origin = new URL(page.url()).origin;
  await page.getByRole("link", { name: persona(key).name, exact: true }).click();
  await page.waitForURL((url) => url.origin !== origin && !url.pathname.startsWith("/sign-in"));
}
