// Demo workflows that touch several modules at once: what the product's worker jobs would do, simulated in-page.
import { ME } from "../data/seed";
import type { Application, BrregEntry, Org, Person, Stage } from "../data/types";
import { NOW, at, fmtOrgnr } from "./format";
import { addActivity, flash, getState, nextId, patchDb, toast } from "./store";

const STAGE_LABEL: Record<Stage, string> = {
  received: "Mottatt",
  review: "Under vurdering",
  jury: "Hos juryen",
  recommended: "Innstilt",
  declined: "Avslått",
};

export function moveApplication(id: string, stage: Stage): void {
  const app = getState().db.applications.find((a) => a.id === id);
  if (!app || app.stage === stage) return;
  // The moved card goes to the top of its new column, where the eye already is.
  patchDb((db) => ({ applications: [{ ...app, stage }, ...db.applications.filter((a) => a.id !== id)] }));
  flash(id);
  addActivity({ type: "phase", at: new Date(), orgId: app.orgId, actorId: ME, title: `${app.caseNo} flyttet til «${STAGE_LABEL[stage]}»` });
}

export function setScore(appId: string, jurorId: string, criterion: number, score: number): void {
  patchDb((db) => ({
    applications: db.applications.map((a) => {
      if (a.id !== appId) return a;
      const row = [...(a.scores[jurorId] ?? [0, 0, 0, 0])];
      row[criterion] = score;
      return { ...a, scores: { ...a.scores, [jurorId]: row } };
    }),
  }));
}

export function weightedScore(app: Application, jurorId?: string): number | null {
  const { criteria } = getState().db;
  const rows = jurorId ? [app.scores[jurorId]].filter(Boolean) : Object.values(app.scores);
  const complete = rows.filter((r): r is number[] => !!r && r.every((v) => v > 0));
  if (!complete.length) return null;
  const sum = complete.reduce((acc, r) => acc + r.reduce((s, v, i) => s + v * criteria[i]!.weight, 0), 0);
  return sum / complete.length;
}

export function toggleAttendance(eventId: string, personId: string): void {
  patchDb((db) => ({
    events: db.events.map((e) =>
      e.id !== eventId
        ? e
        : {
            ...e,
            registrations: e.registrations.map((r) =>
              r.personId === personId ? { ...r, status: r.status === "attended" ? "registered" : "attended" } : r,
            ),
          },
    ),
  }));
  flash(`${eventId}:${personId}`);
}

/** A cancellation frees a seat: the first on the waiting list moves up and gets an e-mail (class D, no undo needed). */
export function cancelRegistration(eventId: string, personId: string): void {
  const ev = getState().db.events.find((e) => e.id === eventId);
  if (!ev) return;
  const firstWaiting = ev.registrations.find((r) => r.status === "waitlist");
  patchDb((db) => ({
    events: db.events.map((e) =>
      e.id !== eventId
        ? e
        : {
            ...e,
            registrations: e.registrations
              .filter((r) => r.personId !== personId)
              .map((r) => (r.personId === firstWaiting?.personId ? { ...r, status: "registered", at: new Date() } : r)),
          },
    ),
  }));
  if (firstWaiting) {
    const p = personById(firstWaiting.personId);
    flash(`${eventId}:${firstWaiting.personId}`);
    toast({ title: `${fullName(p)} rykket opp fra ventelisten`, body: "Bekreftelse sendt på e-post", tone: "success" });
    addActivity({ type: "registration", at: new Date(), orgId: p?.orgId ?? undefined, personId: p?.id, actorId: "system", title: `Rykket opp fra venteliste: ${ev.title}` });
  }
}

export function registerToEvent(eventId: string, personId: string): void {
  const ev = getState().db.events.find((e) => e.id === eventId);
  if (!ev || ev.registrations.some((r) => r.personId === personId)) return;
  const taken = ev.registrations.filter((r) => r.status !== "waitlist" && r.status !== "cancelled").length;
  const status = taken < ev.capacity ? "registered" : "waitlist";
  patchDb((db) => ({
    events: db.events.map((e) => (e.id === eventId ? { ...e, registrations: [...e.registrations, { personId, status, at: new Date() }] } : e)),
  }));
  flash(`${eventId}:${personId}`);
  const p = personById(personId);
  addActivity({ type: "registration", at: new Date(), orgId: p?.orgId ?? undefined, personId, actorId: "system", title: `${status === "waitlist" ? "Venteliste" : "Påmeldt"}: ${ev.title}`, meta: "Via skjema på nettsiden" });
}

export function personById(id: string | undefined): Person | undefined {
  return getState().db.persons.find((p) => p.id === id);
}

export function fullName(p: Person | undefined): string {
  return p ? `${p.first} ${p.last}` : "Ukjent";
}

/** Creates the organisation (and its manager as a contact) from a Brønnøysund record; returns the org id. */
export function createOrgFromBrreg(entry: BrregEntry, ownerId = ME): string {
  const existing = getState().db.orgs.find((o) => o.orgnr === entry.orgnr);
  if (existing) return existing.id;
  const id = nextId("o");
  const [first, ...rest] = entry.manager.split(" ");
  const org: Org = {
    id,
    name: entry.name,
    orgnr: entry.orgnr,
    kommune: entry.kommune,
    postnr: entry.postnr,
    address: entry.address,
    nace: entry.nace,
    phase: entry.founded >= 2024 ? "Oppstart" : "Vekst",
    employees: entry.employees,
    revenueMnok: 0,
    founded: entry.founded,
    tags: [],
    ownerId,
    lastActivity: new Date(),
  };
  const domain = entry.name.replace(/ AS$/, "").toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a").replace(/[^a-z]/g, "");
  const person: Person = {
    id: nextId("p"),
    first: first ?? entry.manager,
    last: rest.join(" "),
    title: "Daglig leder",
    orgId: id,
    email: `${(first ?? "post").toLowerCase().replace(/ø/g, "o").replace(/å/g, "a").replace(/æ/g, "ae")}@${domain}.no`,
    consentNews: false,
    consentTracking: false,
  };
  patchDb((db) => ({ orgs: [org, ...db.orgs], persons: [person, ...db.persons] }));
  flash(id);
  addActivity({ type: "phase", at: new Date(), orgId: id, actorId: "system", title: "Opprettet fra Enhetsregisteret", meta: `Org.nr. ${fmtOrgnr(entry.orgnr)} · NACE ${entry.nace.code}` });
  return id;
}

/** The case number the next web application gets: one above the highest in the register. */
export function peekCaseNo(): string {
  const max = Math.max(...getState().db.applications.map((a) => Number(a.caseNo.slice(-4))));
  return `S-2026-${String(max + 1).padStart(4, "0")}`;
}

/** The web form path of the hero: Brreg lookup → contact → case → receipt, all without a human. */
export function receiveWebApplication(entry: BrregEntry, title: string, summary: string, caseNo = peekCaseNo()): Application {
  const orgId = createOrgFromBrreg(entry, "s3");
  const contact = getState().db.persons.find((p) => p.orgId === orgId)!;
  const app: Application = {
    id: nextId("app"),
    caseNo,
    orgId,
    contactId: contact.id,
    title,
    amount: 350_000,
    stage: "received",
    submittedAt: new Date(),
    summary,
    category: entry.nace.label.split(" ").slice(0, 3).join(" "),
    scores: {},
  };
  patchDb((db) => ({
    applications: [...db.applications, app],
    notices: [{ id: nextId("n"), at: new Date(), kind: "submission", text: `Ny søknad i «Vekstprogrammet vår 2027»: ${app.caseNo}`, appId: app.id, orgId, read: false }, ...db.notices],
  }));
  flash(app.id);
  addActivity({ type: "submission", at: new Date(), orgId, personId: contact.id, actorId: "system", title: `Søknad ${app.caseNo} mottatt via nettskjema`, meta: "Kvittering sendt automatisk" });
  toast({ title: `Ny søknad: ${app.caseNo}`, body: `${entry.name} · kvittering sendt`, tone: "info" });
  return app;
}

export function addNote(orgId: string, title: string, body: string): void {
  addActivity({ type: "note", at: new Date(), orgId, actorId: ME, title, body });
}

/** Sends after a 10 s undo window; delivery and the click come back as provider webhooks would. */
export function sendEmail(opts: { orgId: string; personId?: string; subject: string; bulk?: number }): void {
  const p = personById(opts.personId);
  const undoMs = opts.bulk ? 30_000 : 10_000;
  toast(
    {
      title: opts.bulk ? `Sender til ${opts.bulk} mottakere` : `Sender til ${fullName(p)}`,
      body: opts.subject,
      undoMs,
      tone: "default",
    },
    {
      commit: () => {
        const a = addActivity({ type: "email", at: new Date(), orgId: opts.orgId, personId: p?.id, actorId: ME, title: `E-post: ${opts.subject}`, meta: "Sendt" });
        window.setTimeout(() => updateMeta(a.id, "Levert"), 1600);
        window.setTimeout(() => updateMeta(a.id, "Levert · klikket lenken"), 5200);
      },
    },
  );
}

function updateMeta(activityId: string, meta: string): void {
  patchDb((db) => ({ activities: db.activities.map((a) => (a.id === activityId ? { ...a, meta } : a)) }));
  flash(activityId);
}

export type SignStep = "draft" | "sent" | "opened" | "signedFirst" | "signed";

/** BankID signing as the provider reports it: sent → opened → first signer → all signed → PDF archived. */
export function startSigning(orgId: string, onStep: (s: SignStep) => void): () => void {
  const timers: number[] = [];
  const steps: [SignStep, number][] = [
    ["sent", 400],
    ["opened", 2200],
    ["signedFirst", 4200],
    ["signed", 6400],
  ];
  for (const [step, ms] of steps) timers.push(window.setTimeout(() => onStep(step), ms));
  timers.push(
    window.setTimeout(() => {
      addActivity({ type: "signature", at: new Date(), orgId, actorId: ME, title: "Samarbeidsavtale signert med BankID", meta: "2 av 2 har signert · PDF arkivert" });
      toast({ title: "Avtalen er signert", body: "Signert PDF lagt på organisasjonskortet", tone: "success" });
    }, 6600),
  );
  return () => timers.forEach((t) => window.clearTimeout(t));
}

export const today = () => at(0, NOW.getHours(), NOW.getMinutes());
