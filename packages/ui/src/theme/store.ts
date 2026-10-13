"use client";

import { useSyncExternalStore } from "react";
import { THEME_COOKIE, writePreferenceCookie } from "../preferences/cookies.ts";
import { resolveThemePreference, type ThemePreference } from "./preference.ts";

/**
 * Where a theme choice is remembered: staff keeps it in the `crm_theme` cookie (read by the server for the next
 * page); public keeps it in the `?theme` query of the current URL (no cookies, design-system §11).
 */
export type ThemePersistence = "cookie" | "query";

const listeners = new Set<() => void>();

/** The server renders the preference into `<html data-theme>`; the DOM is the single source of truth. */
function readPreference(): ThemePreference {
  return resolveThemePreference(document.documentElement.getAttribute("data-theme"));
}

/** Applies the preference to `<html data-theme>`; `data-theme-switching` stops colour transitions for one frame. */
function applyPreference(preference: ThemePreference): void {
  const root = document.documentElement;
  root.setAttribute("data-theme-switching", "");
  root.setAttribute("data-theme", preference);
  // Force a style flush with transitions off before re-enabling them.
  window.getComputedStyle(root).getPropertyValue("color-scheme");
  requestAnimationFrame(() => {
    root.removeAttribute("data-theme-switching");
  });
}

function persist(preference: ThemePreference, persistence: ThemePersistence): void {
  if (persistence === "cookie") {
    writePreferenceCookie(THEME_COOKIE, preference);
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.set("theme", preference);
  window.history.replaceState(window.history.state, "", url);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setThemePreference(preference: ThemePreference, persistence: ThemePersistence): void {
  applyPreference(preference);
  persist(preference, persistence);
  for (const listener of listeners) listener();
}

/**
 * Current preference. While hydrating it is "system"; the toggle only shows it inside its closed-by-default menu,
 * so the brief server value never reaches the screen.
 */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, readPreference, () => "system");
}
