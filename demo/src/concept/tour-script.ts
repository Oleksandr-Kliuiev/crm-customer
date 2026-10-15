// The guided tour's script: six chapters of one working day, played by a cursor on the real (embedded) demo.
// Each chapter makes sure what it needs exists, so any chapter can be started on its own.
import { moveApplication, receiveWebApplication } from "../lib/actions";
import { getState, go, openSheet, setRole } from "../lib/store";

export interface TourApi {
  sleep(ms: number): Promise<void>;
  /** Moves the cursor to the element marked data-tour="…" (waits for it to appear) and returns it. */
  point(target: string): Promise<HTMLElement>;
  /** point(), a visible press, then a real click — or `action` instead when the element is not a plain button. */
  click(target: string, action?: () => void): Promise<void>;
  press(): Promise<void>;
}

export interface Chapter {
  title: string;
  text: string;
  /** Measured playing time, for the chapter's progress bar. */
  seconds: number;
  run(t: TourApi): Promise<void>;
}

const TITLE = "Sporbar laks fra merd til butikk";
const SUMMARY = "Bruker sensordata og blokkjede for å dokumentere opphav og kvalitet. Søker støtte til pilot med to dagligvarekjeder.";

function ensureApplication() {
  const { applications, brreg } = getState().db;
  return applications.find((a) => a.title === TITLE) ?? receiveWebApplication(brreg[0]!, TITLE, SUMMARY);
}

export const CHAPTERS: Chapter[] = [
  {
    title: "Søknaden kommer inn",
    seconds: 11,
    text: "En gründer søker på nettsiden. Organisasjonen hentes fra Brønnøysund, kontakten opprettes og kvitteringen sendes, uten at noen rører tastaturet.",
    async run(t) {
      setRole("advisor");
      go({ page: "today" });
      await t.sleep(1700);
      ensureApplication();
      await t.sleep(1500);
      await t.point("feed-0");
      await t.sleep(800);
      await t.click("feed-0-org");
      await t.sleep(1500);
      await t.point("org-brreg");
      await t.sleep(2400);
    },
  },
  {
    title: "KI leser søknaden",
    seconds: 12,
    text: "Rådgiveren åpner søknaden og får et kort sammendrag med nøkkeltall. KI foreslår, mennesker bestemmer.",
    async run(t) {
      setRole("advisor");
      const app = ensureApplication();
      await t.click("nav-apps");
      await t.sleep(1300);
      await t.click(`card-${app.caseNo}`, () => openSheet({ kind: "app", id: app.id }));
      await t.sleep(1300);
      await t.click("ai-regen");
      await t.sleep(4600);
      await t.click("sheet-close");
      await t.sleep(700);
    },
  },
  {
    title: "Juryen scorer på mobilen",
    seconds: 15.5,
    text: "Søknaden går videre til juryen. Et eksternt jurymedlem logger inn med engangskode og ser bare søknadene det er tildelt.",
    async run(t) {
      const app = ensureApplication();
      if (getState().route.page !== "apps" || getState().role !== "advisor") {
        setRole("advisor");
        go({ page: "apps" });
        await t.sleep(1200);
      }
      await t.point(`card-${app.caseNo}`);
      await t.press();
      await t.point("col-jury");
      moveApplication(app.id, "jury");
      await t.sleep(1600);
      await t.point("role-select");
      await t.press();
      setRole("jury");
      await t.sleep(1700);
      for (const [ci, n] of [
        [0, 4],
        [1, 5],
        [2, 4],
        [3, 4],
      ] as const) {
        await t.click(`score-${ci}-${n}`);
        await t.sleep(300);
      }
      await t.click("jury-deliver");
      await t.sleep(2600);
    },
  },
  {
    title: "Avtalen signeres med BankID",
    seconds: 13.5,
    text: "Innstilte søkere får samarbeidsavtalen rett fra organisasjonskortet. Signert PDF arkiveres der automatisk.",
    async run(t) {
      setRole("advisor");
      const org = getState().db.orgs.find((o) => o.name === "Tangrand Biomarin AS")!;
      go({ page: "org", id: org.id });
      await t.sleep(1500);
      await t.click("org-sign");
      await t.sleep(1100);
      await t.click("sign-send");
      await t.sleep(7300);
      await t.click("sheet-close");
      await t.sleep(600);
    },
  },
  {
    title: "Innsjekk på frokostmøtet",
    seconds: 10.5,
    text: "Neste morgen sjekkes deltakerne inn på nettbrett ved døren. Ved avbud rykker ventelisten opp, og evalueringen går ut av seg selv etterpå.",
    async run(t) {
      setRole("advisor");
      go({ page: "event", id: "e1" });
      await t.sleep(1500);
      await t.click("tab-checkin");
      await t.sleep(1000);
      for (const i of [0, 1, 2, 3]) {
        await t.click(`checkin-${i}`);
        await t.sleep(380);
      }
      await t.sleep(1600);
    },
  },
  {
    title: "Alt på ett sted",
    seconds: 6.5,
    text: "Søknader, jury, avtaler og arrangementer havner på én tidslinje. Dere eier både systemet og dataene.",
    async run(t) {
      setRole("advisor");
      go({ page: "today" });
      await t.sleep(1500);
      await t.point("kpi-0");
      await t.sleep(1200);
      await t.point("feed-0");
      await t.sleep(2600);
    },
  },
];
