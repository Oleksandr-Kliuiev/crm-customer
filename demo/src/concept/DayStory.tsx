// "En dag i systemet": a timed walk through one working day; each step can be opened in the live demo.
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../components/ui";
import { type Route, setRole, showDemo } from "../lib/store";
import { CheckinScene, EvalScene, IntakeScene, JuryScene, SignScene, TodayScene } from "./DayScenes";

const STEPS: { time: string; title: string; body: string; scene: ReactNode; route: Route }[] = [
  { time: "08:30", title: "Dagen starter i «I dag»", body: "Nye søknader, dagens oppgaver og morgendagens frokostmøte på én skjerm.", scene: <TodayScene />, route: { page: "today" } },
  { time: "09:10", title: "En søknad kommer inn fra nettsiden", body: "Organisasjon fra Brreg, kontakt uten dubletter og kvittering med saksnummer, helt automatisk.", scene: <IntakeScene />, route: { page: "forms" } },
  { time: "11:00", title: "Juryen vurderer på mobilen", body: "Et eksternt jurymedlem logger inn med engangskode og ser bare sine søknader.", scene: <JuryScene />, route: { page: "jury" } },
  { time: "13:30", title: "Avtalen går til BankID-signering", body: "Rådgiveren sender avtalen fra organisasjonskortet. Signert PDF havner på kortet.", scene: <SignScene />, route: { page: "org", id: "o7" } },
  { time: "15:00", title: "Innsjekk ved døren", body: "Nettbrett ved inngangen; ved avbud rykker ventelisten opp av seg selv.", scene: <CheckinScene />, route: { page: "event", id: "e1" } },
  { time: "17:00", title: "Evalueringen går ut av seg selv", body: "Spørreskjemaet sendes to timer etter slutt, og svarene samles som grafer.", scene: <EvalScene />, route: { page: "event", id: "e4" } },
];

const STEP_MS = 6200;

export function DayStory() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const playing = !reduce && inView && !paused;

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setI((x) => (x + 1) % STEPS.length), STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, i]);

  const step = STEPS[i]!;
  return (
    <section id="dag" className="scroll-mt-16 border-b border-border">
      <div ref={ref} className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 lg:py-20" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="eyebrow">En dag i systemet</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">Fra morgenoversikt til evaluering, uten regneark ved siden av</h2>
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <ol className="flex flex-col gap-1">
            {STEPS.map((s, idx) => {
              const active = idx === i;
              return (
                <li key={s.time}>
                  <button type="button" onClick={() => setI(idx)} aria-current={active ? "step" : undefined} className={`relative flex w-full gap-4 overflow-hidden rounded-xl px-4 py-3 text-left transition-colors ${active ? "bg-card shadow-raised" : "hover:bg-accent/60"}`}>
                    <span className={`w-12 shrink-0 font-mono text-sm tnum ${active ? "text-link" : "text-muted-foreground"}`}>{s.time}</span>
                    <span className="min-w-0">
                      <span className={`block text-[16px] font-semibold ${active ? "" : "text-muted-foreground"}`}>{s.title}</span>
                      <AnimatePresence initial={false}>
                        {active && (
                          <motion.span initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="block overflow-hidden text-[15px] text-muted-foreground">
                            {s.body}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </span>
                    {active && playing && (
                      <motion.span key={`p${i}`} className="absolute bottom-0 left-0 h-0.5 bg-link" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: STEP_MS / 1000, ease: "linear" }} />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-col gap-3">
            <div className="relative min-h-[380px] overflow-hidden rounded-2xl border border-border bg-wash p-5 font-sans">
              <AnimatePresence mode="wait">
                <motion.div key={i} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: "spring", stiffness: 260, damping: 28 }}>
                  <p className="mb-4 font-mono text-xs text-muted-foreground">
                    {step.time} · {step.title}
                  </p>
                  {step.scene}
                </motion.div>
              </AnimatePresence>
            </div>
            <Button className="w-fit flex-row-reverse" icon={<ArrowRight size={15} />} onClick={() => (step.route.page === "jury" ? (setRole("jury"), showDemo()) : (setRole("advisor"), showDemo(step.route)))}>
              Prøv dette i demoen
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
