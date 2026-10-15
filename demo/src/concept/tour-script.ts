// The guided tour: six short scenes of one working day, played by a cursor on the real (embedded) demo.
// Each scene makes sure what it needs exists, so any scene can be started on its own.
import { moveApplication, receiveWebApplication } from "../lib/actions";
import { getState, go, openSheet, setRole } from "../lib/store";

export interface TourApi {
  sleep(ms: number): Promise<void>;
  /** Moves the cursor to the element marked data-tour="…" (waits for it to appear) and returns it. */
  point(target: string): Promise<HTMLElement>;
  /** point(), a visible press, then a real click — or `action` instead when the element is not a plain button. */
  click(target: string, action?: () => void): Promise<void>;
  /** Types into a field the way a person would. */
  type(target: string, text: string): Promise<void>;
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
    title: "Dagen starter i «I dag»",
    seconds: 9,
    text: "Rådgiveren ser det som haster: oppgaver, dagens møter og innsendinger systemet ikke kunne koble selv. Én avhuking, én kobling, ferdig.",
    async run(t) {
      setRole("advisor");
      go({ page: "today" });
      await t.sleep(1600);
      await t.click("task-0");
      await t.sleep(1400);
      await t.click("sub-link-0");
      await t.sleep(2400);
    },
  },
  {
    title: "En søknad kommer inn",
    seconds: 13,
    text: "En gründer søker på nettsiden. Organisasjonen hentes fra Brønnøysund, kvitteringen sendes, og rådgiveren får et varsel. KI skriver et kort sammendrag med kildene.",
    async run(t) {
      setRole("advisor");
      ensureApplication();
      await t.sleep(1400);
      await t.click("nav-notifications");
      await t.sleep(1100);
      await t.click("notice-0");
      await t.sleep(1500);
      await t.click("ai-regen");
      await t.sleep(4600);
    },
  },
  {
    title: "Alt om virksomheten på ett kort",
    seconds: 12,
    text: "Registerdata, personer, signerte avtaler og hele historikken. Notatet skrives rett inn og havner i tidslinjen.",
    async run(t) {
      setRole("advisor");
      const app = ensureApplication();
      if (getState().sheet?.kind !== "app") {
        go({ page: "apps" });
        openSheet({ kind: "app", id: app.id });
        await t.sleep(900);
      }
      await t.click("app-org");
      await t.sleep(1500);
      await t.point("org-brreg");
      await t.sleep(1200);
      await t.type("composer-text", "Ringte Kristin. Piloten starter i januar, de sender budsjettet før fristen.");
      await t.sleep(400);
      await t.click("composer-save");
      await t.sleep(1800);
    },
  },
  {
    title: "Juryen vurderer",
    seconds: 15,
    text: "Søknaden flyttes til juryen. Et eksternt jurymedlem logger inn som gjest og ser bare sine søknader, med kriteriene ved siden av.",
    async run(t) {
      const app = ensureApplication();
      setRole("advisor");
      go({ page: "apps" });
      await t.sleep(1300);
      await t.point(`card-${app.caseNo}`);
      await t.press();
      await t.point("col-jury");
      moveApplication(app.id, "jury");
      await t.sleep(1500);
      await t.point("role-select");
      await t.press();
      setRole("jury");
      await t.sleep(1600);
      for (const [ci, n] of [
        [0, 4],
        [1, 5],
        [2, 4],
        [3, 4],
      ] as const) {
        await t.click(`score-${ci}-${n}`);
        await t.sleep(250);
      }
      await t.click("jury-deliver");
      await t.sleep(2200);
    },
  },
  {
    title: "Avtalen signeres med BankID",
    seconds: 13.5,
    text: "Innstilte søkere får samarbeidsavtalen fra kortet. Statusene kommer inn av seg selv, og signert PDF arkiveres der.",
    async run(t) {
      setRole("advisor");
      const org = getState().db.orgs.find((o) => o.name === "Tangrand Biomarin AS")!;
      go({ page: "org", id: org.id });
      await t.sleep(1400);
      await t.click("org-sign");
      await t.sleep(1000);
      await t.click("sign-send");
      await t.sleep(7300);
      await t.click("sheet-close");
      await t.sleep(500);
    },
  },
  {
    title: "Innsjekk på frokostmøtet",
    seconds: 9,
    text: "Neste morgen sjekkes deltakerne inn på nettbrett ved døren. Ved avbud rykker ventelisten opp, og evalueringen sendes ut etterpå.",
    async run(t) {
      setRole("advisor");
      go({ page: "event", id: "e1" });
      await t.sleep(1400);
      await t.click("tab-checkin");
      await t.sleep(900);
      for (const i of [0, 1, 2, 3]) {
        await t.click(`checkin-${i}`);
        await t.sleep(300);
      }
      await t.sleep(1500);
    },
  },
];
