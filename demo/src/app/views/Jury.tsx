// What an external jury member sees after signing in with a one-time code: only assigned applications, on a phone.
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronRight, FileText, ShieldCheck, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/ui";
import type { Application } from "../../data/types";
import { setScore, weightedScore } from "../../lib/actions";
import { addDays, fmtDate, fmtNumber, NOW } from "../../lib/format";
import { springPop } from "../../lib/motion";
import { toast, useStore } from "../../lib/store";

const JUROR = "j1";

const isDone = (a: Application) => !!a.scores[JUROR]?.every((v) => v > 0);

export function Jury() {
  const lang = useStore((s) => s.lang);
  const apps = useStore((s) => s.db.applications);
  const orgs = useStore((s) => s.db.orgs);
  const criteria = useStore((s) => s.db.criteria);
  const assigned = useMemo(() => apps.filter((a) => a.stage === "jury" && a.conflictJurorId !== JUROR), [apps]);
  // The application on screen stays put when its last criterion is scored; «Neste» moves on.
  const [currentId, setCurrentId] = useState(() => (assigned.find((a) => !isDone(a)) ?? assigned[0])?.id ?? null);
  const [delivered, setDelivered] = useState<string | null>(null);
  const app = assigned.find((a) => a.id === currentId) ?? assigned.find((a) => !isDone(a)) ?? assigned[0];
  const next = assigned.find((a) => a.id !== app?.id && !isDone(a));
  const doneCount = assigned.filter(isDone).length;
  if (!app) return <p className="text-muted-foreground">Ingen tildelte søknader.</p>;
  const org = orgs.find((o) => o.id === app.orgId)!;
  const mine = app.scores[JUROR] ?? [0, 0, 0, 0];
  const ready = mine.every((v) => v > 0);
  const avg = weightedScore(app, JUROR);
  const deadline = addDays(NOW, 5);

  return (
    <div className="mx-auto flex max-w-5xl flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center">
      <div className="w-full max-w-[400px] shrink-0 rounded-[2.4rem] border border-border bg-card p-2.5 shadow-overlay">
        <div className="flex h-[672px] flex-col overflow-hidden rounded-[1.9rem] border border-border bg-background">
          <header className="flex flex-col gap-1.5 border-b border-border px-4 pt-5 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex-1 font-semibold">Mine vurderinger</span>
              <span className="text-[13px] text-muted-foreground">Frist {fmtDate(deadline, lang)}</span>
            </div>
            <span className="text-[13px] text-muted-foreground">
              Vekstprogrammet vår 2027 · {doneCount} av {assigned.length} levert
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-secondary">
              <motion.span className="block h-full rounded-full bg-foreground" animate={{ width: `${(doneCount / assigned.length) * 100}%` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
            </span>
          </header>
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.main
                key={app.id}
                initial={{ x: "100%", opacity: 0.6 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: "-100%", opacity: 0.6 }}
                transition={{ type: "spring", stiffness: 300, damping: 32 }}
                className="scrollbar-thin absolute inset-0 flex flex-col gap-4 overflow-y-auto px-4 py-4"
              >
                <AnimatePresence>
                  {delivered === app.id && (
                    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={springPop} className="flex items-center gap-3 rounded-xl bg-success-subtle p-3 text-success-subtle-foreground">
                      <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...springPop, delay: 0.1 }} className="inline-flex size-8 items-center justify-center rounded-full bg-success text-white">
                        <Check size={18} strokeWidth={3} />
                      </motion.span>
                      <span className="text-sm">
                        <strong className="block">Vurderingen er levert</strong>
                        Vektet snitt {avg !== null ? fmtNumber(avg, lang, 1) : "–"}. Du kan endre den fram til fristen.
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
                <section className="flex flex-col gap-2">
                  <h2 className="text-xl leading-tight font-semibold">{org.name}</h2>
                  <p className="text-[13px] text-muted-foreground">
                    Søknad {app.caseNo} · {app.title}
                  </p>
                  <div className="flex flex-col gap-1 rounded-xl bg-info-subtle p-3">
                    <span className="flex items-center gap-1 text-xs font-semibold text-info-subtle-foreground">
                      <Sparkles size={12} /> KI-sammendrag · kontroller mot søknaden
                    </span>
                    <span className="text-sm leading-snug">{app.summary}</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm text-link">
                    <FileText size={14} /> Les hele søknaden (PDF, 12 sider)
                  </span>
                </section>
                {criteria.map((c, ci) => (
                  <div key={c.id} role="radiogroup" aria-label={c.label} className="flex flex-col gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="flex-1 text-[15px] font-semibold">{c.label}</span>
                      <span className="text-[13px] text-muted-foreground">vekt {Math.round(c.weight * 100)} %</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => {
                        const on = mine[ci] === n;
                        return (
                          <motion.button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-label={`${c.label}: ${n} av 5`}
                            data-tour={`score-${ci}-${n}`}
                            whileTap={{ scale: 0.9 }}
                            animate={on ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                            transition={springPop}
                            onClick={() => setScore(app.id, JUROR, ci, n)}
                            className={`h-11 rounded-lg border text-[15px] font-semibold tnum transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-accent"}`}
                          >
                            {n}
                          </motion.button>
                        );
                      })}
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>Svak</span>
                      <span>Svært god</span>
                    </div>
                  </div>
                ))}
                <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
                  Kommentar til juryen
                  <textarea rows={3} placeholder="Kun synlig for juryen og rådgiverne" className="rounded-lg border border-input bg-transparent px-3 py-2 text-sm font-normal" />
                </label>
                <button type="button" className="w-fit text-sm text-link" onClick={() => toast({ title: "Inhabilitet registrert", body: "Søknaden fjernes fra din liste", tone: "info" })}>
                  Jeg er inhabil i denne søknaden
                </button>
              </motion.main>
            </AnimatePresence>
          </div>
          <footer className="flex items-center gap-2 border-t border-border px-4 pt-3 pb-5">
            <span className="flex-1 text-[13px] text-muted-foreground tnum">{ready ? `Vektet snitt ${avg !== null ? fmtNumber(avg, lang, 1) : "–"}` : `${mine.filter((v) => v > 0).length} av 4 kriterier vurdert`}</span>
            {delivered === app.id && next ? (
              <Button variant="outline" icon={<ChevronRight size={16} />} onClick={() => (setCurrentId(next.id), setDelivered(null))}>
                Neste
              </Button>
            ) : (
              <Button variant="primary" size="lg" disabled={!ready} onClick={() => setDelivered(app.id)} data-tour="jury-deliver">
                Lever
              </Button>
            )}
          </footer>
        </div>
      </div>
      <aside className="flex max-w-sm flex-col gap-4 text-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Slik ser juryen det</h1>
        <p className="text-muted-foreground">Thomas Berg er ekstern jurymedlem. Han logger inn som gjest i Microsoft Entra ID med en engangskode på e-post, uten eget passord og uten lisens.</p>
        <ul className="flex flex-col gap-3">
          {[
            ["Bare tildelte søknader", "Databasen slipper ikke gjennom andre søknader, uansett hva som skjer i appen."],
            ["Habilitet", "Et jurymedlem som melder seg inhabil, ser ikke søknaden; rådgiverne ser markeringen."],
            ["Vektet snitt", "Kriteriene og vektene settes per søknadsrunde; snittet regnes ut med en gang."],
          ].map(([h, b]) => (
            <li key={h} className="flex gap-3">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-success" />
              <span>
                <strong className="block">{h}</strong>
                <span className="text-muted-foreground">{b}</span>
              </span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
