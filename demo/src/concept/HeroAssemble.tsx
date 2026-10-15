// The hero's thesis in motion: seven scattered tools (mail, spreadsheets, PDFs, brreg.no, HubSpot) collapse into one
// calm CRM window. Starts on the scattered state (visible at rest), plays once in view, can be replayed.
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { BadgeCheck, FileText, RotateCcw, Signature, SquareKanban, Ticket } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Phase = "chaos" | "merge" | "order";

const TOOLS: { label: string; sub: string; x: number; y: number; r: number; hue: number }[] = [
  { label: "Innboks", sub: "47 uleste · «Søknad til Vekstprogrammet»", x: 2, y: 3, r: -6, hue: 250 },
  { label: "jury_vurdering_FINAL_v3.xlsx", sub: "Snittet regnes ut for hånd", x: 50, y: 0, r: 4, hue: 150 },
  { label: "HubSpot", sub: "12 områder betalt · 5 i bruk", x: 57, y: 27, r: -3, hue: 40 },
  { label: "brreg.no", sub: "Søk på org.nr., kopier, lim inn", x: 0, y: 36, r: 5, hue: 220 },
  { label: "Påmeldte_frokostmøte.xlsx", sub: "44 rader · hvem står på venteliste?", x: 46, y: 55, r: -5, hue: 150 },
  { label: "Avtale_signert_scan.pdf", sub: "Skrevet ut, signert, scannet", x: 4, y: 68, r: 3, hue: 25 },
  { label: "Squarespace-skjema", sub: "Videresendt til e-post", x: 30, y: 84, r: -2, hue: 270 },
];

const FEED = [
  { icon: <FileText size={13} />, text: "Søknad S-2026-0119 mottatt · kvittering sendt" },
  { icon: <BadgeCheck size={13} />, text: "Fjordglans Akvakultur AS hentet fra Enhetsregisteret" },
  { icon: <Signature size={13} />, text: "Avtale signert med BankID · 2 av 2" },
  { icon: <Ticket size={13} />, text: "38 av 50 påmeldt til frokostmøtet" },
];

export function HeroAssemble() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4, once: true });
  const [phase, setPhase] = useState<Phase>(reduce ? "order" : "chaos");
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (reduce) {
      setPhase("order");
      return;
    }
    if (!inView) return;
    setPhase("chaos");
    const a = window.setTimeout(() => setPhase("merge"), 2600);
    const b = window.setTimeout(() => setPhase("order"), 3500);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [inView, run, reduce]);

  const merged = phase !== "chaos";

  return (
    <div ref={ref} className="relative flex flex-col gap-3">
      <div className="relative h-[400px] sm:h-[460px]">
        {/* The scattered tools */}
        {TOOLS.map((t, i) => (
          <motion.div
            key={t.label}
            className="absolute w-[min(250px,58%)] rounded-xl border border-night-line bg-night-raised/90 px-3.5 py-2.5 shadow-overlay backdrop-blur-sm"
            style={{ left: `${t.x}%`, top: `${t.y}%` }}
            initial={false}
            animate={
              merged
                ? { left: "50%", top: "50%", x: "-50%", y: "-50%", rotate: 0, scale: 0.35, opacity: 0 }
                : { left: `${t.x}%`, top: `${t.y}%`, x: "0%", y: ["0%", "-6%", "0%"], rotate: t.r, scale: 1, opacity: 1 }
            }
            transition={
              merged
                ? { duration: 0.75, delay: i * 0.05, ease: [0.5, 0, 0.2, 1] }
                : { y: { duration: 4 + i * 0.4, repeat: Infinity, ease: "easeInOut" }, default: { type: "spring", stiffness: 140, damping: 18, delay: i * 0.04 } }
            }
          >
            <p className="flex items-center gap-2 truncate font-sans text-[13px] font-semibold text-night-fg">
              <span className="size-2 shrink-0 rounded-full" style={{ background: `oklch(0.72 0.14 ${t.hue})` }} />
              <span className="truncate">{t.label}</span>
            </p>
            <p className="truncate font-sans text-xs text-night-muted">{t.sub}</p>
          </motion.div>
        ))}

        {/* The one system */}
        <AnimatePresence>
          {phase === "order" && (
            <motion.div
              key={`crm-${run}`}
              className="absolute inset-x-[4%] top-[8%] bottom-[6%] overflow-hidden rounded-2xl border border-border bg-background font-sans text-foreground shadow-overlay"
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 220, damping: 24 }}
            >
              <motion.span className="pointer-events-none absolute inset-0 rounded-2xl" initial={{ boxShadow: "0 0 0 0 var(--glow)" }} animate={{ boxShadow: ["0 0 0 0 var(--glow)", "0 0 0 10px transparent"] }} transition={{ duration: 1.2, delay: 0.2 }} />
              <div className="flex h-9 items-center gap-2 border-b border-border px-3 text-xs text-muted-foreground">
                <span className="inline-flex size-5 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">C</span>
                CRM · I dag
              </div>
              <div className="flex h-[calc(100%-36px)]">
                <div className="flex w-10 flex-col items-center gap-3 border-r border-border bg-sidebar py-3 text-muted-foreground">
                  {[0, 1, 2, 3, 4].map((n) => (
                    <span key={n} className={`size-4 rounded ${n === 0 ? "bg-foreground" : "bg-border"}`} />
                  ))}
                </div>
                <motion.div className="flex min-w-0 flex-1 flex-col gap-3 p-4" initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.09, delayChildren: 0.15 } } }}>
                  <motion.p variants={{ hide: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }} className="text-base font-semibold">
                    God morgen, Kari
                  </motion.p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      ["Nye søknader", "3"],
                      ["Oppgaver i dag", "4"],
                      ["Frokostmøtet", "38/50"],
                    ].map(([k, v]) => (
                      <motion.div key={k} variants={{ hide: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} className="rounded-lg border border-border p-2">
                        <p className="truncate text-[10px] text-muted-foreground">{k}</p>
                        <p className="text-lg leading-tight font-semibold tnum">{v}</p>
                      </motion.div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {FEED.map((f) => (
                      <motion.div key={f.text} variants={{ hide: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} className="flex items-center gap-2 rounded-md bg-secondary/60 px-2 py-1.5 text-[11px]">
                        <span className="text-info">{f.icon}</span>
                        <span className="truncate">{f.text}</span>
                      </motion.div>
                    ))}
                  </div>
                  <motion.p variants={{ hide: { opacity: 0 }, show: { opacity: 1 } }} className="mt-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <SquareKanban size={12} /> Søknader, arrangementer, e-post og avtaler på samme tidslinje
                  </motion.p>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex items-center gap-3 font-sans text-sm">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={phase === "order" ? "after" : "before"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="flex-1 text-night-muted">
            {phase === "order" ? "Med eget CRM: alt på ett sted, oppdatert av seg selv." : "I dag: sju verktøy, og mye kopiering mellom dem."}
          </motion.p>
        </AnimatePresence>
        {!reduce && phase === "order" && (
          <button type="button" onClick={() => setRun((n) => n + 1)} className="inline-flex items-center gap-1.5 rounded-full border border-night-line px-3 py-1 text-xs text-night-fg hover:bg-night-raised">
            <RotateCcw size={12} /> Vis igjen
          </button>
        )}
      </div>
    </div>
  );
}
