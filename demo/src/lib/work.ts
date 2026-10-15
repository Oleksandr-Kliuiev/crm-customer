// Everyday actions behind «I dag», the record page and the lists. Reversible internal changes (design-system §6.1,
// class A) run at once and offer «Angre»; anything that leaves the building waits in an undo window (class D).
import { ME } from "../data/seed";
import type { Org, Task } from "../data/types";
import { at, dayDiff, NOW } from "./format";
import { fullName, personById } from "./actions";
import { addActivity, flash, getState, patchDb, toast } from "./store";

function setTask(id: string, patch: Partial<Task>): void {
  patchDb((db) => ({ tasks: db.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
}

export function completeTask(id: string): void {
  const task = getState().db.tasks.find((t) => t.id === id);
  if (!task || task.done) return;
  setTask(id, { done: true });
  toast({ title: "Oppgaven er fullført", body: task.title, undoMs: 10_000 }, { undo: () => setTask(id, { done: false }) });
}

export function reopenTask(id: string): void {
  setTask(id, { done: false });
}

/** «Utsett ▸ I morgen / Neste uke»: the task moves group with a spring; the toast can put it back. */
export function snoozeTask(id: string, when: "tomorrow" | "nextWeek"): void {
  const task = getState().db.tasks.find((t) => t.id === id);
  if (!task) return;
  const before = task.due;
  const days = when === "tomorrow" ? 1 : ((8 - NOW.getDay()) % 7 || 7);
  setTask(id, { due: at(days, 16) });
  flash(id);
  toast({ title: when === "tomorrow" ? "Utsatt til i morgen" : "Utsatt til neste uke", body: task.title, undoMs: 10_000 }, { undo: () => setTask(id, { due: before }) });
}

export function isOverdue(t: Task): boolean {
  return !t.done && dayDiff(t.due) < 0;
}

/** «Koble · Opprett ny · Ignorer» for a submission the matcher was unsure about. */
export function resolveSubmission(id: string, status: "linked" | "created" | "ignored"): void {
  const sub = getState().db.submissions.find((s) => s.id === id);
  if (!sub) return;
  const person = personById(sub.candidateId);
  patchDb((db) => ({ submissions: db.submissions.map((s) => (s.id === id ? { ...s, status } : s)) }));
  if (status === "linked" && person) {
    addActivity({ type: "submission", at: new Date(), orgId: person.orgId ?? undefined, personId: person.id, actorId: ME, title: `Innsending koblet: ${sub.form}`, meta: `${sub.email} lagt til som ekstra adresse` });
  }
  const title = status === "linked" ? `Koblet til ${fullName(person)}` : status === "created" ? `Ny person opprettet: ${sub.name}` : "Innsendingen er ignorert";
  toast({ title, body: sub.form, undoMs: 10_000 }, { undo: () => patchDb((db) => ({ submissions: db.submissions.map((s) => (s.id === id ? { ...s, status: "pending" } : s)) })) });
}

export function markNoticeRead(id: string): void {
  patchDb((db) => ({ notices: db.notices.map((n) => (n.id === id ? { ...n, read: true } : n)) }));
}

export function markAllNoticesRead(): void {
  patchDb((db) => ({ notices: db.notices.map((n) => ({ ...n, read: true })) }));
}

export function resolveProblem(id: string, message: string): void {
  patchDb((db) => ({ problems: db.problems.map((p) => (p.id === id ? { ...p, resolved: true } : p)) }));
  toast({ title: message, tone: "success" });
}

/** A reminder e-mail to a juror: external, so it waits 10 s and can be undone (class D). */
export function remindJuror(jurorId: string, pending: number): void {
  const juror = getState().db.staff.find((s) => s.id === jurorId);
  if (!juror) return;
  toast({ title: `Påminnelse til ${juror.name}`, body: `${pending} vurderinger gjenstår · fristen er om 5 dager`, undoMs: 10_000 }, {
    commit: () => addActivity({ type: "email", at: new Date(), actorId: ME, title: `Påminnelse sendt til ${juror.name}`, meta: "Vekstprogrammet vår 2027" }),
  });
}

export function logMeeting(meetingId: string, text: string): void {
  const m = getState().db.meetings.find((x) => x.id === meetingId);
  if (!m) return;
  patchDb((db) => ({ meetings: db.meetings.map((x) => (x.id === meetingId ? { ...x, logged: true } : x)) }));
  addActivity({ type: "note", at: new Date(), orgId: m.orgId, actorId: ME, title: `Møtenotat: ${m.title}`, body: text });
  toast({ title: "Møtenotatet er lagret", body: m.title, tone: "success" });
}

/** One field on the record, saved alone (design-system §6.2); returns the undo. */
export function updateOrg(id: string, patch: Partial<Org>): () => void {
  const before = getState().db.orgs.find((o) => o.id === id);
  if (!before) return () => {};
  const keys = Object.keys(patch) as (keyof Org)[];
  const prev = Object.fromEntries(keys.map((k) => [k, before[k]])) as Partial<Org>;
  patchDb((db) => ({ orgs: db.orgs.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
  return () => patchDb((db) => ({ orgs: db.orgs.map((o) => (o.id === id ? { ...o, ...prev } : o)) }));
}

/** Bulk change from the selection bar: the owner of several organisations at once. */
export function assignOwner(ids: string[], ownerId: string): void {
  const before = new Map(getState().db.orgs.filter((o) => ids.includes(o.id)).map((o) => [o.id, o.ownerId]));
  const owner = getState().db.staff.find((s) => s.id === ownerId);
  patchDb((db) => ({ orgs: db.orgs.map((o) => (ids.includes(o.id) ? { ...o, ownerId } : o)) }));
  ids.forEach(flash);
  toast(
    { title: `${ids.length} ${ids.length === 1 ? "organisasjon" : "organisasjoner"} tildelt ${owner?.name ?? ""}`, undoMs: 10_000 },
    { undo: () => patchDb((db) => ({ orgs: db.orgs.map((o) => (before.has(o.id) ? { ...o, ownerId: before.get(o.id)! } : o)) })) },
  );
}

export const myId = () => (getState().role === "admin" ? "s2" : ME);
