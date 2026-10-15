// One in-memory store for the whole demo (useSyncExternalStore). Selectors must return existing references.
import { useSyncExternalStore } from "react";
import { createDb, ME } from "../data/seed";
import type { Activity, Db, RoleKey, Task } from "../data/types";
import type { Lang } from "./format";

export type Page = "today" | "notifications" | "orgs" | "org" | "people" | "apps" | "events" | "event" | "forms" | "email" | "meetings" | "tasks" | "settings" | "jury";

export interface Route {
  page: Page;
  id?: string;
  /** A sub-view of the page, e.g. the event's check-in or the email composer. */
  tab?: string;
}

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone: "default" | "success" | "info";
  undoMs?: number;
  createdAt: number;
}

export type Sheet =
  | { kind: "app"; id: string }
  | { kind: "org"; id: string }
  | { kind: "email"; orgId: string; personId?: string; templateId?: string }
  | { kind: "sign"; orgId: string }
  | { kind: "neworg" }
  | null;

export interface State {
  view: "concept" | "demo";
  route: Route;
  role: RoleKey;
  theme: "system" | "light" | "dark";
  lang: Lang;
  db: Db;
  toasts: Toast[];
  palette: boolean;
  live: boolean;
  flash: Record<string, number>;
  sheet: Sheet;
  /** The concept page's guided tour is driving the embedded demo (AI uses prepared answers, no live calls). */
  tour: boolean;
  /** Table density (design-system §8): 40 px or 32 px rows. */
  density: "comfortable" | "compact";
  /** Ids of the list the current record was opened from, for «Forrige / Neste» on the record page. */
  listNav: string[];
  /** Recently opened records for the palette's empty state, newest first. */
  recent: { page: "org" | "event"; id: string }[];
  /** The keyboard shortcut sheet («?»). */
  help: boolean;
}

const initialView = (): State["view"] => (location.hash.startsWith("#demo") ? "demo" : "concept");

let state: State = {
  view: initialView(),
  route: { page: "today" },
  role: "advisor",
  theme: "system",
  lang: "nb",
  db: createDb(),
  toasts: [],
  palette: false,
  live: true,
  flash: {},
  sheet: null,
  tour: false,
  density: "comfortable",
  listNav: [],
  recent: [{ page: "org", id: "o7" }, { page: "event", id: "e1" }, { page: "org", id: "o1" }],
  help: false,
};

const listeners = new Set<() => void>();

export const getState = () => state;

export function setState(update: (s: State) => State): void {
  state = update(state);
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(state),
  );
}

let seq = 1000;
export const nextId = (prefix: string) => `${prefix}${++seq}`;

export function patchDb(update: (db: Db) => Partial<Db>): void {
  setState((s) => ({ ...s, db: { ...s.db, ...update(s.db) } }));
}

export function flash(id: string): void {
  setState((s) => ({ ...s, flash: { ...s.flash, [id]: Date.now() } }));
}

// Navigation -----------------------------------------------------------------------------------------------------

export function showDemo(route?: Route): void {
  if (location.hash !== "#demo") history.replaceState(null, "", "#demo");
  setState((s) => ({ ...s, view: "demo", route: route ?? s.route, sheet: null, palette: false }));
  window.scrollTo({ top: 0 });
}

export function showConcept(anchor?: string): void {
  history.replaceState(null, "", anchor ? `#${anchor}` : "#konsept");
  setState((s) => ({ ...s, view: "concept", sheet: null, palette: false }));
  requestAnimationFrame(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" });
    else window.scrollTo({ top: 0 });
  });
}

export function go(route: Route): void {
  setState((s) => ({
    ...s,
    route,
    sheet: null,
    palette: false,
    recent:
      route.id && (route.page === "org" || route.page === "event")
        ? [{ page: route.page, id: route.id }, ...s.recent.filter((r) => r.id !== route.id)].slice(0, 8)
        : s.recent,
  }));
  document.getElementById("demo-main")?.scrollTo({ top: 0 });
  if (state.view === "demo") window.scrollTo({ top: 0 });
}

/** Fresh synthetic data and a neutral screen: the guided tour always tells the same story. */
export function resetDemo(): void {
  setState((s) => ({ ...s, db: createDb(), toasts: [], sheet: null, palette: false, role: "advisor", route: { page: "today" }, flash: {} }));
}

export function setTour(tour: boolean): void {
  setState((s) => ({ ...s, tour }));
}

export function openSheet(sheet: Sheet): void {
  setState((s) => ({ ...s, sheet, palette: false }));
}

export function setRole(role: RoleKey): void {
  setState((s) => ({ ...s, role, sheet: null, route: role === "jury" ? { page: "jury" } : { page: "today" } }));
}

export function setLang(lang: Lang): void {
  document.documentElement.lang = lang === "nb" ? "nb" : "en";
  setState((s) => ({ ...s, lang }));
}

export function setPalette(open: boolean): void {
  setState((s) => ({ ...s, palette: open }));
}

export function setHelp(help: boolean): void {
  setState((s) => ({ ...s, help, palette: false }));
}

export function setDensity(density: State["density"]): void {
  setState((s) => ({ ...s, density }));
}

export function setListNav(ids: string[]): void {
  setState((s) => ({ ...s, listNav: ids }));
}

export function setLive(live: boolean): void {
  setState((s) => ({ ...s, live }));
}

// Toasts with an undo window (design-system §6.1 class D: 10 s for one recipient, 30 s for a mailing) ------------

interface ToastHooks {
  commit?: () => void;
  undo?: () => void;
}
const hooks = new Map<string, ToastHooks & { timer?: number }>();

export function toast(t: Omit<Toast, "id" | "createdAt" | "tone"> & { tone?: Toast["tone"] }, h: ToastHooks = {}): string {
  const id = nextId("toast");
  const entry: ToastHooks & { timer?: number } = { ...h };
  const life = t.undoMs ?? 4200;
  entry.timer = window.setTimeout(() => {
    hooks.get(id)?.commit?.();
    hooks.delete(id);
    dismissToast(id);
  }, life);
  hooks.set(id, entry);
  setState((s) => ({ ...s, toasts: [...s.toasts.slice(-3), { tone: "default", ...t, id, createdAt: Date.now() }] }));
  return id;
}

export function dismissToast(id: string): void {
  setState((s) => ({ ...s, toasts: s.toasts.filter((x) => x.id !== id) }));
}

export function undoToast(id: string): void {
  const entry = hooks.get(id);
  if (entry?.timer) window.clearTimeout(entry.timer);
  entry?.undo?.();
  hooks.delete(id);
  dismissToast(id);
}

// Domain actions ---------------------------------------------------------------------------------------------------

export function addActivity(a: Omit<Activity, "id">): Activity {
  const activity: Activity = { id: nextId("a"), ...a };
  patchDb((db) => ({
    activities: [activity, ...db.activities],
    orgs: a.orgId ? db.orgs.map((o) => (o.id === a.orgId ? { ...o, lastActivity: a.at } : o)) : db.orgs,
  }));
  flash(activity.id);
  return activity;
}

export function addTask(t: Omit<Task, "id" | "done" | "assigneeId"> & { assigneeId?: string }): Task {
  const task: Task = { id: nextId("t"), done: false, assigneeId: t.assigneeId ?? ME, ...t };
  patchDb((db) => ({ tasks: [task, ...db.tasks] }));
  flash(task.id);
  return task;
}

export function toggleTask(id: string): void {
  patchDb((db) => ({ tasks: db.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }));
}

export function applyTheme(theme: State["theme"], origin?: { x: number; y: number }): void {
  const root = document.documentElement;
  const apply = () => {
    if (theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    setState((s) => ({ ...s, theme }));
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || reduce || !origin) {
    apply();
    return;
  }
  const radius = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
  doc.startViewTransition(apply).ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${radius}px at ${origin.x}px ${origin.y}px)`] },
      { duration: 520, easing: "cubic-bezier(0.2, 0, 0.38, 0.9)", pseudoElement: "::view-transition-new(root)" },
    );
  });
}

window.addEventListener("hashchange", () => {
  const view = initialView();
  if (view !== state.view) setState((s) => ({ ...s, view }));
});
