// Synthetic CRM data: 8 staff, 32 organisations, ~70 people, a feed of activity and the advisor's tasks.
import { at } from "../lib/format";
import { chance, int, mulberry32, pick, type Rng } from "../lib/rng";
import { FIRST_NAMES, KOMMUNER, LAST_NAMES, NACE, ORG_SEEDS, STREETS, TITLES } from "./catalog";
import { seedPrograms } from "./seed-programs";
import { seedWork } from "./seed-work";
import type { Activity, Db, Org, Person, Phase, Staff, Task } from "./types";

export const ME = "s1";

const STAFF: Staff[] = [
  { id: "s1", name: "Kari Nordvik", title: "Rådgiver", role: "Rådgiver", hue: 255 },
  { id: "s2", name: "Anne Vik", title: "Daglig leder", role: "Administrator", hue: 20 },
  { id: "s3", name: "Ola Brekke", title: "Rådgiver", role: "Rådgiver", hue: 150 },
  { id: "s4", name: "Maren Solheim", title: "Rådgiver", role: "Rådgiver", hue: 310 },
  { id: "s5", name: "Jonas Lien", title: "Rådgiver", role: "Rådgiver", hue: 200 },
  { id: "s6", name: "Sigrid Aas", title: "Arrangementsansvarlig", role: "Rådgiver", hue: 80 },
  { id: "s7", name: "Erik Myhre", title: "Rådgiver", role: "Rådgiver", hue: 340 },
  { id: "s8", name: "Hanne Bø", title: "Økonomi", role: "Leser", hue: 120 },
  { id: "j1", name: "Thomas Berg", title: "Ekstern jury", role: "Jurymedlem", guest: true, hue: 40 },
  { id: "j2", name: "Lise Moe", title: "Ekstern jury", role: "Jurymedlem", guest: true, hue: 280 },
];

const ADVISORS = ["s1", "s1", "s3", "s4", "s5", "s6", "s7"] as const;

const ascii = (s: string) =>
  s.toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").replace(/å/g, "a").replace(/é/g, "e").replace(/[^a-z0-9]/g, "");

function orgnr(r: Rng): string {
  let s = String(pick(r, [9, 9, 8]));
  for (let i = 0; i < 8; i++) s += String(int(r, 0, 9));
  return s;
}

function sizeFor(r: Rng, phase: Phase): { employees: number; revenue: number; founded: number } {
  switch (phase) {
    case "Idé":
      return { employees: int(r, 1, 2), revenue: 0, founded: int(r, 2025, 2026) };
    case "Oppstart":
      return { employees: int(r, 2, 8), revenue: Math.round(r() * 30) / 10, founded: int(r, 2022, 2025) };
    case "Vekst":
      return { employees: int(r, 8, 40), revenue: int(r, 4, 42) + Math.round(r() * 9) / 10, founded: int(r, 2015, 2023) };
    case "Etablert":
      return { employees: int(r, 15, 120), revenue: int(r, 12, 160), founded: int(r, 1986, 2014) };
  }
}

function makeOrgs(r: Rng): Org[] {
  return ORG_SEEDS.map(([name, naceKey, tags, phase], i) => {
    const k = i === 0 ? KOMMUNER[0]! : chance(r, 0.4) ? KOMMUNER[0]! : pick(r, KOMMUNER);
    const size = sizeFor(r, phase);
    return {
      id: `o${i + 1}`,
      name,
      orgnr: orgnr(r),
      kommune: k.name,
      postnr: `${k.postnr} ${k.place}`,
      address: `${pick(r, STREETS)} ${int(r, 1, 48)}`,
      nace: NACE[naceKey]!,
      phase,
      employees: size.employees,
      revenueMnok: size.revenue,
      founded: size.founded,
      tags,
      ownerId: i < 3 ? "s1" : pick(r, ADVISORS),
      lastActivity: at(-30, 9),
    };
  });
}

function makePersons(r: Rng, orgs: Org[]): Person[] {
  const used = new Set<string>(["Ingrid Haugland", "Per Hjelle"]);
  const persons: Person[] = [
    { id: "p1", first: "Ingrid", last: "Haugland", title: "Daglig leder", orgId: "o1", email: "ingrid@havbrisanalyse.no", consentNews: true, consentTracking: true },
    { id: "p2", first: "Per", last: "Hjelle", title: "Teknisk leder", orgId: "o1", email: "per@havbrisanalyse.no", consentNews: true, consentTracking: false },
  ];
  let n = 3;
  for (const org of orgs.slice(1)) {
    const count = chance(r, 0.3) ? 3 : 2;
    const domain = `${ascii(org.name.replace(/ AS$/, ""))}.no`;
    for (let i = 0; i < count; i++) {
      let first = pick(r, FIRST_NAMES);
      let last = pick(r, LAST_NAMES);
      while (used.has(`${first} ${last}`)) {
        first = pick(r, FIRST_NAMES);
        last = pick(r, LAST_NAMES);
      }
      used.add(`${first} ${last}`);
      persons.push({
        id: `p${n++}`,
        first,
        last,
        title: i === 0 ? pick(r, ["Daglig leder", "Gründer"]) : pick(r, TITLES.slice(2)),
        orgId: org.id,
        email: `${ascii(first)}@${domain}`,
        consentNews: chance(r, 0.7),
        consentTracking: chance(r, 0.42),
      });
    }
  }
  return persons;
}

const NOTES = [
  ["Møtenotat: budsjett 2027", "Gikk gjennom budsjettet. Trenger hjelp med likviditetsplan før søknadsfristen."],
  ["Første møte", "Interessert i Vekstprogrammet. Sender kort presentasjon innen fredag."],
  ["Møtenotat: patentstrategi", "Diskuterte patentsøknad og mulige industripartnere i regionen."],
  ["Oppfølging etter frokostmøtet", "Vil delta på gründerkurset og ønsker en egen time om prising."],
  ["Investorkontakt", "Ønsker kontakt med investorer. Foreslo investormøtet i november."],
  ["Status pilot", "Pilot hos to kunder. Trenger testlokaler i Bergen fra januar."],
] as const;

const EMAILS = [
  ["E-post: Invitasjon til frokostmøte", "Levert · klikket lenken"],
  ["E-post: Oppfølging etter møtet", "Levert · åpnet (usikker)"],
  ["E-post: Program for gründerkurset", "Levert"],
  ["E-post: Påminnelse om dokumentasjon", "Levert · klikket lenken"],
] as const;

function makeActivities(r: Rng, orgs: Org[], persons: Person[]): Activity[] {
  const acts: Activity[] = [];
  let n = 1;
  const add = (a: Omit<Activity, "id">) => acts.push({ id: `a${n++}`, ...a });
  for (const org of orgs) {
    const people = persons.filter((p) => p.orgId === org.id);
    const count = int(r, 3, 7);
    for (let i = 0; i < count; i++) {
      const day = -int(r, 1, 48);
      const when = at(day, int(r, 8, 16), pick(r, [0, 10, 15, 30, 45]));
      const person = people.length ? pick(r, people) : undefined;
      const kind = pick(r, ["note", "note", "email", "email", "meeting", "registration", "call", "phase"] as const);
      const actor = org.ownerId;
      if (kind === "note") {
        const [title, body] = pick(r, NOTES);
        add({ type: "note", at: when, orgId: org.id, personId: person?.id, actorId: actor, title, body });
      } else if (kind === "email") {
        const [title, meta] = pick(r, EMAILS);
        add({ type: "email", at: when, orgId: org.id, personId: person?.id, actorId: actor, title, meta });
      } else if (kind === "meeting") {
        add({ type: "meeting", at: when, orgId: org.id, personId: person?.id, actorId: actor, title: "Møte booket via Microsoft Bookings", meta: "30 min · Teams" });
      } else if (kind === "registration") {
        add({ type: "registration", at: when, orgId: org.id, personId: person?.id, actorId: "system", title: "Påmeldt: Workshop: Søknadsskriving", meta: "Via skjema på nettsiden" });
      } else if (kind === "call") {
        add({ type: "call", at: when, orgId: org.id, personId: person?.id, actorId: actor, title: "Samtale logget", body: "Kort avklaring om fremdrift og neste møte." });
      } else {
        add({ type: "phase", at: when, orgId: org.id, actorId: actor, title: `Fase endret til ${org.phase}` });
      }
    }
    if (chance(r, 0.25)) {
      add({ type: "signature", at: at(-int(r, 2, 30), 13, 20), orgId: org.id, personId: people[0]?.id, actorId: org.ownerId, title: "Samarbeidsavtale signert med BankID", meta: "2 av 2 har signert · PDF arkivert" });
    }
  }
  // The advisor's morning: what landed today.
  add({ type: "submission", at: at(0, 7, 42), orgId: "o9", actorId: "system", title: "Ny søknad mottatt via nettskjema", meta: "Kvittering sendt automatisk" });
  add({ type: "email", at: at(0, 8, 5), orgId: "o1", personId: "p1", actorId: "s1", title: "E-post: Oppfølging etter møtet", meta: "Levert · klikket lenken" });
  add({ type: "registration", at: at(0, 8, 31), orgId: "o7", actorId: "system", title: "Påmeldt: Frokostmøte: Grønn omstilling i havbruket", meta: "Via skjema på nettsiden" });
  return acts.sort((a, b) => b.at.getTime() - a.at.getTime());
}

function makeTasks(): Task[] {
  const t = (id: string, title: string, day: number, assigneeId: string, orgId?: string): Task => ({
    id,
    title,
    due: at(day, 16),
    done: false,
    assigneeId,
    orgId,
  });
  return [
    t("t1", "Ring Ingrid Haugland om budsjettet", 0, "s1", "o1"),
    t("t2", "Les søknad S-2026-0109 før juryfristen", 0, "s1", "o3"),
    t("t3", "Send program til påmeldte på frokostmøtet", 0, "s1"),
    t("t4", "Følg opp Glimmer Solkraft etter befaringen", -1, "s1", "o9"),
    t("t5", "Oppdater fase for Kvernhus Mat", 1, "s1", "o6"),
    t("t6", "Avtal signering med Tangrand Biomarin", 1, "s1", "o7"),
    t("t7", "Forbered innlegg til konferansen", 3, "s1"),
    t("t8", "Planlegg evaluering av workshopen", 5, "s1"),
    t("t9", "Bestill lokale til gründerkurset", 2, "s6"),
    t("t10", "Kontroller fakturagrunnlag for oktober", 4, "s8"),
  ];
}

export function createDb(): Db {
  const r = mulberry32(20261015);
  const orgs = makeOrgs(r);
  const persons = makePersons(r, orgs);
  const activities = makeActivities(r, orgs, persons);
  for (const org of orgs) {
    const latest = activities.find((a) => a.orgId === org.id);
    if (latest) org.lastActivity = latest.at;
  }
  return { staff: STAFF, orgs, persons, activities, tasks: makeTasks(), ...seedPrograms(r, orgs, persons), ...seedWork(persons) };
}
