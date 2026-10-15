// "Live" mode: a short, finite script of things that happen outside the office while the demo is open — a web
// registration, a link click, an application from the website, a booking. Each arrives the way a webhook would.
import { useEffect } from "react";
import { receiveWebApplication, registerToEvent } from "../lib/actions";
import { addActivity, getState, toast, useStore } from "../lib/store";

type Step = () => void;

const registerSomeone: Step = () => {
  const { events, persons } = getState().db;
  const ev = events.find((e) => e.id === "e1");
  if (!ev) return;
  const taken = new Set(ev.registrations.map((r) => r.personId));
  const p = persons.find((x) => !taken.has(x.id) && x.orgId);
  if (!p) return;
  registerToEvent("e1", p.id);
  toast({ title: `Ny påmelding: ${p.first} ${p.last}`, body: ev.title, tone: "info" });
};

const STEPS: [number, Step][] = [
  [7_000, registerSomeone],
  [
    19_000,
    () => {
      addActivity({ type: "email", at: new Date(), orgId: "o1", personId: "p1", actorId: "system", title: "Ingrid Haugland klikket lenken i «Oppfølging etter møtet»", meta: "Lenke: book neste møte" });
    },
  ],
  [
    32_000,
    () => {
      const entry = getState().db.brreg[0]!;
      receiveWebApplication(
        entry,
        "Sporbar laks fra merd til butikk",
        "Bruker sensordata og blokkjede for å dokumentere opphav og kvalitet. Søker støtte til pilot med to dagligvarekjeder.",
      );
    },
  ],
  [
    46_000,
    () => {
      addActivity({ type: "meeting", at: new Date(), orgId: "o13", actorId: "s5", title: "Møte booket via Microsoft Bookings", meta: "Jonas Lien · 30 min · Teams" });
      toast({ title: "Ny booking for Jonas Lien", body: "Lysfjell Analyse AS · i morgen 10:00", tone: "info" });
    },
  ],
  [60_000, registerSomeone],
];

export function useLiveFeed(): void {
  const live = useStore((s) => s.live);
  const view = useStore((s) => s.view);
  const role = useStore((s) => s.role);
  useEffect(() => {
    if (!live || view !== "demo" || role === "jury") return;
    const started = Date.now();
    const timers = STEPS.map(([ms, step], i) =>
      done.has(i)
        ? 0
        : window.setTimeout(() => {
            done.add(i);
            step();
          }, Math.max(0, ms - elapsed)),
    );
    return () => {
      elapsed += Date.now() - started;
      timers.forEach((t) => t && window.clearTimeout(t));
    };
  }, [live, view, role]);
}

/** Live time already spent and steps already shown survive pausing, so the script resumes instead of restarting. */
const done = new Set<number>();
let elapsed = 0;
