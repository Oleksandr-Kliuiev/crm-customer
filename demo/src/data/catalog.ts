// Fictional but plausible West-Norway material for the synthetic data. Any likeness to real businesses is accidental.
import type { Nace, Phase } from "./types";

export const FIRST_NAMES = [
  "Ingrid", "Ola", "Sigrid", "Lars", "Nora", "Henrik", "Ida", "Magnus", "Thea", "Sindre", "Silje", "Eirik",
  "Marte", "Tobias", "Solveig", "Knut", "Astrid", "Vegard", "Eline", "Øyvind", "Ragnhild", "Torbjørn", "Live",
  "Håkon", "Synnøve", "Bjørn", "Guro", "Sverre", "Tuva", "Per", "Kristin", "Arne", "Mari", "Jorunn", "Even",
] as const;

export const LAST_NAMES = [
  "Haugland", "Hjelle", "Tveit", "Berge", "Fosse", "Helland", "Nesheim", "Lunde", "Sandvik", "Dale", "Ulvestad",
  "Midtbø", "Kvamme", "Hovland", "Eide", "Bakke", "Skår", "Lid", "Kleppe", "Opedal", "Grønås", "Rød", "Mo",
  "Vatle", "Rygg", "Seim", "Tysse", "Aasen", "Furnes", "Hope",
] as const;

export const TITLES = [
  "Daglig leder", "Gründer", "Styreleder", "Teknisk leder", "Markedsansvarlig", "Økonomiansvarlig", "Prosjektleder",
] as const;

export const KOMMUNER: readonly { name: string; postnr: string; place: string }[] = [
  { name: "Bergen", postnr: "5003", place: "Bergen" },
  { name: "Voss", postnr: "5700", place: "Voss" },
  { name: "Sogndal", postnr: "6856", place: "Sogndal" },
  { name: "Sunnfjord", postnr: "6800", place: "Førde" },
  { name: "Stord", postnr: "5411", place: "Stord" },
  { name: "Bjørnafjorden", postnr: "5200", place: "Os" },
  { name: "Kvinnherad", postnr: "5460", place: "Husnes" },
  { name: "Ullensvang", postnr: "5750", place: "Odda" },
  { name: "Askøy", postnr: "5300", place: "Kleppestø" },
  { name: "Alver", postnr: "5914", place: "Isdalstø" },
  { name: "Kinn", postnr: "6900", place: "Florø" },
  { name: "Stad", postnr: "6770", place: "Nordfjordeid" },
  { name: "Øygarden", postnr: "5353", place: "Straume" },
  { name: "Lærdal", postnr: "6887", place: "Lærdal" },
];

export const STREETS = [
  "Strandkaien", "Fjordgata", "Næringsvegen", "Kaivegen", "Industrivegen", "Sentrumsvegen", "Elvegata", "Havnegata",
  "Fabrikkgata", "Sjøgata",
] as const;

export const NACE: Record<string, Nace> = {
  it: { code: "62.010", label: "Programmeringstjenester" },
  itc: { code: "62.020", label: "Konsulentvirksomhet tilknyttet informasjonsteknologi" },
  rd: { code: "72.190", label: "Annen forskning og utviklingsarbeid innen naturvitenskap og teknikk" },
  fishfarm: { code: "03.211", label: "Produksjon av matfisk og skalldyr i hav- og kystbasert fiskeoppdrett" },
  fishproc: { code: "10.200", label: "Bearbeiding og konservering av fisk, skalldyr og bløtdyr" },
  build: { code: "41.200", label: "Oppføring av bygninger" },
  transport: { code: "49.410", label: "Godstransport på vei" },
  cafe: { code: "56.101", label: "Drift av restauranter og kafeer" },
  edu: { code: "85.590", label: "Annen undervisning" },
  health: { code: "86.909", label: "Andre helsetjenester" },
  veg: { code: "01.130", label: "Dyrking av grønnsaker, meloner, rot- og knollvekster" },
  cider: { code: "11.030", label: "Produksjon av sider og annen fruktvin" },
  recycle: { code: "38.320", label: "Sortering og bearbeiding av avfall for materialgjenvinning" },
  battery: { code: "27.200", label: "Produksjon av batterier og akkumulatorer" },
  travel: { code: "79.120", label: "Reisearrangørvirksomhet" },
  advice: { code: "70.220", label: "Bedriftsrådgivning og annen administrativ rådgivning" },
  ad: { code: "73.110", label: "Reklamebyråer" },
};

/** name · industry key · tags · phase — 32 fictional companies. */
export const ORG_SEEDS: readonly [string, keyof typeof NACE, string[], Phase][] = [
  ["Havbris Analyse AS", "rd", ["Havbruk", "Teknologi"], "Vekst"],
  ["Lynghei Robotikk AS", "it", ["Teknologi"], "Oppstart"],
  ["Brattberg Havdata AS", "itc", ["Havbruk", "Teknologi"], "Vekst"],
  ["Rimfrost Data AS", "it", ["Teknologi"], "Idé"],
  ["Sjøsprøyt Media AS", "ad", ["Kultur"], "Etablert"],
  ["Kvernhus Mat AS", "veg", ["Mat"], "Oppstart"],
  ["Tangrand Biomarin AS", "fishproc", ["Havbruk", "Sirkulær"], "Vekst"],
  ["Steinvarde Bygg AS", "build", ["Bygg"], "Etablert"],
  ["Glimmer Solkraft AS", "battery", ["Fornybar"], "Oppstart"],
  ["Kaiplass Logistikk AS", "transport", ["Sirkulær"], "Etablert"],
  ["Hvitveis Helse AS", "health", ["Helse"], "Vekst"],
  ["Bergtann Robotikk AS", "rd", ["Teknologi", "Fornybar"], "Idé"],
  ["Lysfjell Analyse AS", "itc", ["Teknologi"], "Vekst"],
  ["Fjordsmak Sider AS", "cider", ["Mat", "Reiseliv"], "Oppstart"],
  ["Breidablikk Læring AS", "edu", ["Utdanning"], "Vekst"],
  ["Tindar Opplevelser AS", "travel", ["Reiseliv"], "Etablert"],
  ["Kvamsøy Akvatek AS", "fishfarm", ["Havbruk"], "Vekst"],
  ["Granli Treverk AS", "build", ["Bygg", "Sirkulær"], "Oppstart"],
  ["Solstreif Batteri AS", "battery", ["Fornybar", "Teknologi"], "Idé"],
  ["Nautnes Marin AS", "fishfarm", ["Havbruk"], "Etablert"],
  ["Myrvang Helse AS", "health", ["Helse", "Teknologi"], "Oppstart"],
  ["Skodde Sensorikk AS", "rd", ["Teknologi"], "Oppstart"],
  ["Grønnhavn Gjenvinning AS", "recycle", ["Sirkulær"], "Vekst"],
  ["Elveland Kafé AS", "cafe", ["Mat", "Reiseliv"], "Etablert"],
  ["Hardangerlys Hagebruk AS", "veg", ["Mat"], "Vekst"],
  ["Fonnaflyt Fornybar AS", "battery", ["Fornybar"], "Vekst"],
  ["Kystlinje Rådgivning AS", "advice", ["Kultur"], "Etablert"],
  ["Ospelund Læring AS", "edu", ["Utdanning", "Teknologi"], "Idé"],
  ["Bølgetopp Teknologi AS", "it", ["Teknologi", "Havbruk"], "Oppstart"],
  ["Lauvik Design AS", "ad", ["Kultur"], "Vekst"],
  ["Stølsheim Smak AS", "fishproc", ["Mat", "Havbruk"], "Oppstart"],
  ["Vindkast Data AS", "itc", ["Teknologi", "Fornybar"], "Idé"],
];

export const TAG_HUES: Record<string, number> = {
  Havbruk: 2,
  Teknologi: 5,
  Fornybar: 4,
  Mat: 7,
  Reiseliv: 3,
  Helse: 8,
  Bygg: 1,
  Kultur: 6,
  Sirkulær: 4,
  Utdanning: 2,
};

export const PROJECT_TITLES: Record<string, string> = {
  "Havbris Analyse AS": "Havdata som tjeneste for oppdrettere",
  "Lynghei Robotikk AS": "Robot for vedlikehold av merder",
  "Brattberg Havdata AS": "Sanntidsvarsling av alger og maneter",
  "Rimfrost Data AS": "Prognoser for strømforbruk i landbruket",
  "Kvernhus Mat AS": "Kortreist grønt til storhusholdning",
  "Tangrand Biomarin AS": "Ingredienser fra tang og tare",
  "Glimmer Solkraft AS": "Batterilager for småkraftverk",
  "Hvitveis Helse AS": "Digital oppfølging etter rehabilitering",
  "Bergtann Robotikk AS": "Inspeksjonsdroner for kraftlinjer",
  "Fjordsmak Sider AS": "Cidergard med opplevelsestilbud",
  "Breidablikk Læring AS": "Læringsplattform for fagbrev",
  "Kvamsøy Akvatek AS": "Lukket merd med lavere lusepåslag",
  "Granli Treverk AS": "Gjenbruk av tre fra riving",
  "Solstreif Batteri AS": "Andrelivsbatterier fra elbiler",
  "Myrvang Helse AS": "Hjemmemåling for KOLS-pasienter",
  "Skodde Sensorikk AS": "Sensorer for skredvarsling",
  "Grønnhavn Gjenvinning AS": "Gjenvinning av tauverk fra havbruk",
  "Bølgetopp Teknologi AS": "Autonom fôringsbåt",
};
