// The advisor's working day around the register: today's meetings, form submissions that need a human decision,
// notifications and the few problems the system could not solve on its own. Times are relative to "now", so the
// demo always opens on a believable morning, afternoon or evening.
import { at } from "../lib/format";
import type { Meeting, Notice, Person, Problem, Submission } from "./types";

function makeMeetings(): Meeting[] {
  return [
    {
      id: "mt1",
      title: "Oppfølging: pilot med oppdrettere",
      start: at(0, 9, 0),
      end: at(0, 9, 45),
      orgId: "o1",
      personIds: ["p1", "p2"],
      ownerId: "s1",
      place: "Teams",
      online: true,
      source: "Bookings",
    },
    {
      id: "mt2",
      title: "Første møte: besøkssenter og sesong",
      start: at(0, 11, 30),
      end: at(0, 12, 15),
      orgId: "o14",
      personIds: [],
      ownerId: "s1",
      place: "Kaihuset, møterom Fløyen",
      online: false,
      source: "Outlook",
    },
    {
      id: "mt3",
      title: "Avklaring før signering",
      start: at(0, 14, 0),
      end: at(0, 14, 30),
      orgId: "o7",
      personIds: [],
      ownerId: "s1",
      place: "Teams",
      online: true,
      source: "Bookings",
    },
    {
      id: "mt4",
      title: "Juryavklaring Vekstprogrammet",
      start: at(0, 15, 30),
      end: at(0, 16, 0),
      personIds: [],
      ownerId: "s1",
      place: "Teams",
      online: true,
      source: "Outlook",
    },
    {
      id: "mt5",
      title: "Budsjett og likviditetsplan",
      start: at(1, 10, 0),
      end: at(1, 10, 30),
      orgId: "o9",
      personIds: [],
      ownerId: "s1",
      place: "Teams",
      online: true,
      source: "Bookings",
    },
    {
      id: "mt6",
      title: "Møte booket via Microsoft Bookings",
      start: at(1, 13, 0),
      end: at(1, 13, 30),
      orgId: "o13",
      personIds: [],
      ownerId: "s5",
      place: "Teams",
      online: true,
      source: "Bookings",
    },
  ];
}

function makeSubmissions(persons: Person[]): Submission[] {
  const byName = (first: string, last: string) => persons.find((p) => p.first === first && p.last === last);
  const ingrid = byName("Ingrid", "Haugland")!;
  const per = byName("Per", "Hjelle")!;
  const third = persons.find((p) => p.orgId === "o2")!;
  return [
    {
      id: "sub1",
      form: "Påmelding: Frokostmøte 16. okt.",
      at: at(0, 7, 12),
      name: "Ingrid Haugland",
      email: "ingrid.haugland@gmail.com",
      orgName: "Havbris Analyse",
      candidateId: ingrid.id,
      reason: "Samme navn og organisasjon, annen e-post",
      status: "pending",
    },
    {
      id: "sub2",
      form: "Kontaktskjema",
      at: at(-1, 16, 40),
      name: "Per Hjelle",
      email: "per@havbris.no",
      orgName: "Havbris Analyse AS",
      candidateId: per.id,
      reason: "E-postadressen ligner (havbrisanalyse.no)",
      status: "pending",
    },
    {
      id: "sub3",
      form: "Søknad: Vekstprogrammet vår 2027",
      at: at(-1, 21, 5),
      name: `${third.first} ${third.last}`,
      email: third.email,
      orgName: "Lynghei Robotikk",
      candidateId: third.id,
      reason: "Organisasjonsnummeret avviker fra registeret",
      status: "pending",
    },
  ];
}

function makeNotices(): Notice[] {
  return [
    { id: "n1", at: at(0, 8, 47), kind: "jury", actorId: "j2", text: "Lise Moe leverte vurdering av S-2026-0107", appId: "app7", orgId: "o2", read: false },
    { id: "n2", at: at(0, 8, 12), kind: "mention", actorId: "s2", text: "Anne Vik nevnte deg i et notat: «Kan du ta signeringen før fredag?»", orgId: "o7", read: false },
    { id: "n3", at: at(0, 7, 42), kind: "submission", text: "Ny søknad i «Vekstprogrammet vår 2027»: S-2026-0118", appId: "app18", orgId: "o9", read: false },
    { id: "n4", at: at(-1, 15, 20), kind: "signature", text: "Breidablikk Læring AS har signert samarbeidsavtalen", orgId: "o15", read: true },
    { id: "n5", at: at(-1, 11, 2), kind: "assigned", actorId: "s2", text: "Anne Vik tildelte deg Glimmer Solkraft AS", orgId: "o9", read: true },
    { id: "n6", at: at(-2, 9, 30), kind: "bounce", text: "2 e-poster i «Nyhetsbrev oktober» kom i retur", read: true },
  ];
}

function makeProblems(): Problem[] {
  return [
    { id: "pr1", kind: "bounce", title: "2 e-poster kom i retur", detail: "Nyhetsbrev oktober · adressene finnes ikke lenger" },
    { id: "pr2", kind: "signature", title: "Signering uten svar i 9 dager", detail: "Grønnhavn Gjenvinning AS · samarbeidsavtale", orgId: "o23" },
    { id: "pr3", kind: "registry", title: "Ny daglig leder i Enhetsregisteret", detail: "Steinvarde Bygg AS · oppdatert i natt", orgId: "o8" },
  ];
}

export function seedWork(persons: Person[]) {
  return { meetings: makeMeetings(), submissions: makeSubmissions(persons), notices: makeNotices(), problems: makeProblems() };
}
