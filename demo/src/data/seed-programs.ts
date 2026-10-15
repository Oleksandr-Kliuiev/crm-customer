// Synthetic programme data: the spring 2027 call with jury scores, events with registrations, templates, mailings
// and a small pool of Brønnøysund-like records for the "new organisation" lookup.
import { at } from "../lib/format";
import { int, shuffle, type Rng } from "../lib/rng";
import { NACE, PROJECT_TITLES } from "./catalog";
import type { Application, BrregEntry, Criterion, EventItem, Mailing, Org, Person, Registration, Stage, Template } from "./types";

export const CALL_NAME = "Vekstprogrammet vår 2027";

export const CRITERIA: Criterion[] = [
  { id: "k1", label: "Markedspotensial", weight: 0.3 },
  { id: "k2", label: "Team og gjennomføringsevne", weight: 0.3 },
  { id: "k3", label: "Innovasjonsgrad", weight: 0.2 },
  { id: "k4", label: "Samfunnsnytte og bærekraft", weight: 0.2 },
];

export const JURORS = ["j1", "j2", "s2"] as const;

const SUMMARIES: Record<string, string> = {
  "Havbris Analyse AS": "Selger ferdigbehandlede havdata til oppdrettere som abonnement. Søker støtte til en pilot med tre oppdrettere i Vestland.",
  "Lynghei Robotikk AS": "Utvikler en undervannsrobot som vasker og inspiserer merder. Søker midler til prototype og testing i sjø.",
  "Brattberg Havdata AS": "Varsler oppdrettere om skadelige alger og maneter med sensorer og satellittdata. Søker støtte til salg i Nord-Norge.",
  "Rimfrost Data AS": "Lager prognoser for strømforbruket på gårdsbruk ut fra vær og drift. Søker støtte til å teste modellen på 20 bruk.",
  "Kvernhus Mat AS": "Leverer kortreiste grønnsaker til kantiner og sykehjem. Søker støtte til kjølelager og ruteplanlegging.",
  "Tangrand Biomarin AS": "Utvinner ingredienser fra tang og tare til næringsmiddelindustrien. Søker støtte til godkjenning og første produksjon.",
  "Glimmer Solkraft AS": "Bygger batterilager som jevner ut produksjonen fra småkraftverk. Søker støtte til et fullskala anlegg på Voss.",
  "Hvitveis Helse AS": "Tilbyr digital oppfølging av pasienter etter rehabilitering. Søker støtte til integrasjon med kommunale journalsystemer.",
  "Bergtann Robotikk AS": "Utvikler droner som inspiserer kraftlinjer automatisk. Søker støtte til godkjenning for flyging utenfor synsrekkevidde.",
  "Fjordsmak Sider AS": "Kombinerer ciderproduksjon med omvisning og smaking for turister. Søker støtte til et nytt besøkssenter.",
  "Breidablikk Læring AS": "Har en læringsplattform som forbereder lærlinger til fagprøven. Søker støtte til nye fag innen bygg og elektro.",
  "Kvamsøy Akvatek AS": "Utvikler en lukket merd som gir mindre lus og rømming. Søker støtte til fullskala test i sjø.",
  "Granli Treverk AS": "Tar vare på trevirke fra riving og selger det som byggevarer. Søker støtte til et sorteringsanlegg.",
  "Solstreif Batteri AS": "Gir brukte elbilbatterier et nytt liv som energilager for bedrifter. Søker støtte til sikkerhetstesting.",
  "Myrvang Helse AS": "Lar KOLS-pasienter måle helsen hjemme og dele data med fastlegen. Søker støtte til en klinisk studie.",
  "Skodde Sensorikk AS": "Lager rimelige sensorer som varsler skred i bratte skråninger. Søker støtte til et nettverk av målestasjoner.",
  "Grønnhavn Gjenvinning AS": "Gjenvinner tauverk og nøter fra havbruket til nye plastprodukter. Søker støtte til en ny produksjonslinje.",
  "Bølgetopp Teknologi AS": "Utvikler en autonom båt som fôrer fisk i merdene. Søker støtte til testing hos to oppdrettere.",
};

/** org name · stage · case number · days since submission */
const PLAN: readonly [string, Stage, string, number][] = [
  ["Fjordsmak Sider AS", "declined", "0101", -38],
  ["Bergtann Robotikk AS", "declined", "0102", -36],
  ["Tangrand Biomarin AS", "recommended", "0103", -34],
  ["Breidablikk Læring AS", "recommended", "0104", -31],
  ["Grønnhavn Gjenvinning AS", "recommended", "0105", -29],
  ["Havbris Analyse AS", "jury", "0106", -24],
  ["Lynghei Robotikk AS", "jury", "0107", -22],
  ["Hvitveis Helse AS", "jury", "0108", -21],
  ["Brattberg Havdata AS", "jury", "0109", -19],
  ["Kvamsøy Akvatek AS", "jury", "0110", -17],
  ["Kvernhus Mat AS", "review", "0111", -12],
  ["Granli Treverk AS", "review", "0112", -10],
  ["Myrvang Helse AS", "review", "0113", -8],
  ["Bølgetopp Teknologi AS", "review", "0114", -6],
  ["Rimfrost Data AS", "received", "0115", -4],
  ["Solstreif Batteri AS", "received", "0116", -2],
  ["Skodde Sensorikk AS", "received", "0117", -1],
  ["Glimmer Solkraft AS", "received", "0118", 0],
];

function scoresFor(r: Rng, stage: Stage): Record<string, number[]> {
  if (stage === "received" || stage === "review") return {};
  const [lo, hi] = stage === "recommended" ? [4, 5] : stage === "declined" ? [2, 3] : [3, 5];
  const out: Record<string, number[]> = {};
  JURORS.forEach((juror, i) => {
    // In the jury column the third juror has not delivered yet: that is what the progress bar shows.
    if (stage === "jury" && i === 2) return;
    out[juror] = CRITERIA.map(() => int(r, lo, hi));
  });
  return out;
}

function makeApplications(r: Rng, orgs: Org[], persons: Person[]): Application[] {
  return PLAN.map(([name, stage, no, day], i) => {
    const org = orgs.find((o) => o.name === name)!;
    const contact = persons.find((p) => p.orgId === org.id)!;
    return {
      id: `app${i + 1}`,
      caseNo: `S-2026-${no}`,
      orgId: org.id,
      contactId: contact.id,
      title: PROJECT_TITLES[name] ?? name,
      amount: int(r, 15, 60) * 10_000,
      stage,
      submittedAt: day === 0 ? at(0, 7, 42) : at(day, int(r, 8, 21), int(r, 0, 59)),
      summary: SUMMARIES[name] ?? "",
      category: org.tags.join(" · "),
      scores: pendingFor(name, scoresFor(r, stage)),
      conflictJurorId: name === "Kvamsøy Akvatek AS" ? "j2" : undefined,
    };
  });
}

/** Thomas Berg (j1) still has three reviews to deliver; Lise Moe (j2) is conflicted on Kvamsøy Akvatek. */
function pendingFor(name: string, scores: Record<string, number[]>): Record<string, number[]> {
  const out = { ...scores };
  if (["Hvitveis Helse AS", "Brattberg Havdata AS", "Kvamsøy Akvatek AS"].includes(name)) delete out.j1;
  if (name === "Kvamsøy Akvatek AS") delete out.j2;
  return out;
}

function regs(people: Person[], n: number, status: Registration["status"], dayFrom: number): Registration[] {
  return people.slice(0, n).map((p, i) => ({ personId: p.id, status, at: at(dayFrom + Math.floor(i / 4), 9 + (i % 8), (i * 7) % 60) }));
}

function makeEvents(r: Rng, persons: Person[]): EventItem[] {
  const pool = () => shuffle(r, persons);
  const p1 = pool();
  const p4 = pool();
  return [
    {
      id: "e1",
      title: "Frokostmøte: Grønn omstilling i havbruket",
      kind: "Frokostmøte",
      start: at(1, 8),
      end: at(1, 9, 30),
      place: "Kaihuset, Bergen",
      capacity: 50,
      registrations: [...regs(p1.slice(0, 38), 38, "registered", -14), ...regs(p1.slice(38, 44), 6, "waitlist", -3)],
    },
    {
      id: "e2",
      title: "Gründerkurs: Fra idé til første kunde",
      kind: "Kurs",
      start: at(8, 9),
      end: at(8, 15),
      place: "Næringshagen, Voss",
      capacity: 24,
      registrations: regs(pool(), 17, "registered", -10),
    },
    {
      id: "e3",
      title: "Konferanse: Vekst på Vestlandet 2026",
      kind: "Konferanse",
      start: at(27, 9),
      end: at(27, 16),
      place: "Fjordhallen, Bergen",
      capacity: 120,
      registrations: regs(pool(), 64, "registered", -20),
    },
    {
      id: "e4",
      title: "Workshop: Søknadsskriving",
      kind: "Workshop",
      start: at(-7, 13),
      end: at(-7, 16),
      place: "Kaihuset, Bergen",
      capacity: 30,
      registrations: [...regs(p4.slice(0, 27), 27, "attended", -25), ...regs(p4.slice(27, 30), 3, "registered", -21)],
      evaluation: {
        responses: 19,
        dist: [0, 1, 2, 6, 10],
        recommend: 0.89,
        comments: [
          "Konkrete eksempler fra tidligere søknader var nyttig.",
          "Mer tid til å jobbe med egen søknad neste gang.",
          "Fint å høre hva juryen legger vekt på.",
        ],
      },
    },
  ];
}

const TEMPLATES: Template[] = [
  {
    id: "tpl1",
    name: "Kvittering for søknad",
    subject: "Vi har mottatt søknaden din ({{saksnummer}})",
    body: "Hei {{fornavn}},\n\nTakk for søknaden fra {{organisasjon}} til Vekstprogrammet vår 2027. Saksnummeret er {{saksnummer}}. Du hører fra oss innen fire uker.\n\nVennlig hilsen\n{{avsender}}",
  },
  {
    id: "tpl2",
    name: "Oppfølging etter møte",
    subject: "Takk for møtet",
    body: "Hei {{fornavn}},\n\nTakk for et godt møte. Her er punktene vi ble enige om, og lenken til å booke neste time.\n\nVennlig hilsen\n{{avsender}}",
  },
  {
    id: "tpl3",
    name: "Invitasjon til arrangement",
    subject: "Invitasjon: {{arrangement}}",
    body: "Hei {{fornavn}},\n\nVelkommen til {{arrangement}}. Meld deg på via lenken; plassene fordeles etter påmeldingstidspunkt.\n\nVennlig hilsen\n{{avsender}}",
  },
  {
    id: "tpl4",
    name: "Svar på søknad: innvilget",
    subject: "Søknaden din er innvilget ({{saksnummer}})",
    body: "Hei {{fornavn}},\n\nVi har gleden av å meddele at søknaden fra {{organisasjon}} er innvilget. Avtalen sendes til signering med BankID.\n\nVennlig hilsen\n{{avsender}}",
  },
];

const MAILINGS: Mailing[] = [
  { id: "m1", name: "Nyhetsbrev oktober", segment: "Alle med samtykke til nyhetsbrev", sentAt: at(-9, 10), recipients: 412, delivered: 405, opened: 207, clicked: 58, unsubscribed: 3 },
  { id: "m2", name: "Invitasjon: Vekst på Vestlandet 2026", segment: "Havbruk og teknologi", sentAt: null, recipients: 0, delivered: 0, opened: 0, clicked: 0, unsubscribed: 0 },
];

const BRREG: BrregEntry[] = [
  { name: "Fjordglans Akvakultur AS", orgnr: "927481306", form: "Aksjeselskap", address: "Strandkaien 18", postnr: "5013 Bergen", kommune: "Bergen", nace: NACE.fishfarm!, founded: 2021, employees: 14, manager: "Kristin Seim" },
  { name: "Havglimt Data AS", orgnr: "931266048", form: "Aksjeselskap", address: "Kaivegen 3", postnr: "6900 Florø", kommune: "Kinn", nace: NACE.it!, founded: 2024, employees: 4, manager: "Even Furnes" },
  { name: "Myrull Design AS", orgnr: "924837715", form: "Aksjeselskap", address: "Elvegata 7", postnr: "5700 Voss", kommune: "Voss", nace: NACE.ad!, founded: 2019, employees: 6, manager: "Mari Tysse" },
  { name: "Skarvheim Fornybar AS", orgnr: "929904132", form: "Aksjeselskap", address: "Næringsvegen 22", postnr: "6856 Sogndal", kommune: "Sogndal", nace: NACE.battery!, founded: 2022, employees: 9, manager: "Arne Rygg" },
  { name: "Tyttebær Mat AS", orgnr: "932175840", form: "Aksjeselskap", address: "Fabrikkgata 11", postnr: "5411 Stord", kommune: "Stord", nace: NACE.veg!, founded: 2025, employees: 2, manager: "Jorunn Vatle" },
  { name: "Havørn Sjøtjenester AS", orgnr: "925590271", form: "Aksjeselskap", address: "Sjøgata 30", postnr: "5300 Kleppestø", kommune: "Askøy", nace: NACE.transport!, founded: 2017, employees: 23, manager: "Sverre Hope" },
];

export function seedPrograms(r: Rng, orgs: Org[], persons: Person[]) {
  return {
    applications: makeApplications(r, orgs, persons),
    criteria: CRITERIA,
    events: makeEvents(r, persons),
    templates: TEMPLATES,
    mailings: MAILINGS,
    brreg: BRREG,
  };
}
