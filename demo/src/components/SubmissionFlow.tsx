// The signature motion: a web application travels from the website into the CRM and becomes an organisation (from
// Brønnøysund), a de-duplicated contact, a receipt with a case number and a card on the board — with no one typing.
// `loop` plays on its own (concept hero); otherwise it runs once per click and `onDone` creates the real records.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BadgeCheck, Building, Check, FileText, Lock, Mail, SquareKanban, UserRound } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { fmtOrgnr } from "../lib/format";

export interface FlowApplicant {
  orgnr: string;
  orgName: string;
  person: string;
  email: string;
  project: string;
  caseNo: string;
  site: string;
}

const FULL = 7;

const STEPS: { icon: ReactNode; title: (a: FlowApplicant) => string; detail: (a: FlowApplicant) => string }[] = [
  { icon: <FileText size={15} />, title: () => "Innsending mottatt", detail: (a) => `Skjema på ${a.site}` },
  { icon: <Building size={15} />, title: (a) => `${a.orgName}`, detail: (a) => `Hentet fra Enhetsregisteret · ${fmtOrgnr(a.orgnr)}` },
  { icon: <UserRound size={15} />, title: (a) => `Kontakt: ${a.person}`, detail: () => "Ingen dublett funnet på e-post" },
  { icon: <Mail size={15} />, title: (a) => `Kvittering sendt · ${a.caseNo}`, detail: () => "Automatisk e-post med saksnummer" },
  { icon: <SquareKanban size={15} />, title: () => "Lagt i «Mottatt»", detail: () => "Klar for rådgiver, med KI-sammendrag" },
];

export function SubmissionFlow({ applicant, loop = false, run = 0, onDone }: { applicant: FlowApplicant; loop?: boolean; run?: number; onDone?: () => void }) {
  const reduce = useReducedMotion();
  // Complete at rest: the first frame (and reduced motion) shows the finished flow.
  const [phase, setPhase] = useState(FULL);
  const timers = useRef<number[]>([]);
  const typed = (text: string, from: number, per = 45) => {
    const n = Math.max(0, Math.min(text.length, Math.floor((tick - from) / per)));
    return phase === FULL ? text : text.slice(0, n);
  };
  const [tick, setTick] = useState(0);
  const start = useRef(0);

  useEffect(() => {
    if (reduce) return;
    if (!loop && run === 0) return;
    let raf = 0;
    // Typing is driven by animation frames only while the fields fill (about 3 s per play), not continuously.
    const typeFrames = () => {
      const t = performance.now() - start.current;
      setTick(t);
      if (t < 3000) raf = requestAnimationFrame(typeFrames);
    };
    const play = () => {
      timers.current.forEach(window.clearTimeout);
      timers.current = [];
      setPhase(0);
      start.current = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(typeFrames);
      const at = (ms: number, p: number) => timers.current.push(window.setTimeout(() => setPhase(p), ms));
      at(2900, 1);
      at(3700, 2);
      at(4200, 3);
      at(4700, 4);
      at(5200, 5);
      at(5700, 6);
      timers.current.push(
        window.setTimeout(() => {
          setPhase(FULL);
          onDone?.();
          if (loop) timers.current.push(window.setTimeout(play, 3400));
        }, 6300),
      );
    };
    const first = window.setTimeout(play, loop ? 1400 : 0);
    return () => {
      window.clearTimeout(first);
      timers.current.forEach(window.clearTimeout);
      cancelAnimationFrame(raf);
    };
  }, [loop, run, reduce]);

  const filled = phase >= 1;
  const orgShown = phase === FULL || tick > 1300;
  const sending = phase === 1;

  return (
    <div className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_56px_minmax(0,1.05fr)]">
      {/* The client's website with the embedded form */}
      <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-raised">
        <div className="flex items-center gap-2 border-b border-border bg-secondary/60 px-3 py-2">
          <span className="flex gap-1">
            <span className="size-2.5 rounded-full bg-border" />
            <span className="size-2.5 rounded-full bg-border" />
            <span className="size-2.5 rounded-full bg-border" />
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-1 rounded-md bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
            <Lock size={10} /> <span className="truncate">{applicant.site}</span>
          </span>
        </div>
        <div className="flex flex-col gap-2.5 p-4">
          <p className="text-[15px] font-semibold">Søk om plass i Vekstprogrammet</p>
          <MiniField label="Organisasjonsnummer" value={typed(fmtOrgnr(applicant.orgnr), 200, 70)} mono />
          <AnimatePresence>
            {orgShown && (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="flex items-center gap-1 text-xs text-success-subtle-foreground">
                <BadgeCheck size={13} /> {applicant.orgName}
              </motion.p>
            )}
          </AnimatePresence>
          <MiniField label="Kontaktperson" value={typed(applicant.person, 1500, 40)} />
          <MiniField label="E-post" value={typed(applicant.email, 1950, 22)} />
          <MiniField label="Prosjekt" value={typed(applicant.project, 2350, 12)} />
          <motion.span
            animate={sending ? { scale: [1, 0.94, 1] } : { scale: 1 }}
            transition={{ duration: 0.3 }}
            className={`mt-1 inline-flex h-9 items-center justify-center rounded-lg text-sm font-medium ${filled || phase === FULL ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}
          >
            {phase >= 1 && phase < FULL ? "Sendt ✓" : "Send søknad"}
          </motion.span>
        </div>
      </div>

      {/* The connector the packet travels along */}
      <div className="relative hidden md:block" aria-hidden="true">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 56 300" preserveAspectRatio="none">
          <path d="M0 150 C 28 150, 28 150, 56 150" stroke="var(--border)" strokeWidth="2" strokeDasharray="4 4" fill="none" />
        </svg>
        <AnimatePresence>
          {phase === 1 && (
            <motion.span
              className="absolute top-1/2 left-0 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-info text-white shadow-overlay"
              initial={{ x: -10, scale: 0.4, opacity: 0 }}
              animate={{ x: 40, scale: 1, opacity: 1 }}
              exit={{ x: 56, scale: 0.4, opacity: 0 }}
              transition={{ duration: 0.75, ease: [0.2, 0, 0.38, 0.9] }}
            >
              <FileText size={14} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* The CRM side */}
      <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-raised">
        <p className="mb-1 flex items-center gap-2 text-[13px] font-semibold">
          <span className="inline-flex size-5 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">C</span>
          CRM · automatisk mottak
        </p>
        <ol className="flex flex-col gap-1.5">
          {STEPS.map((s, i) => {
            const done = phase === FULL || phase >= i + 2;
            return (
              <motion.li
                key={i}
                initial={false}
                animate={{ opacity: done ? 1 : 0.38, x: done ? 0 : 4 }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="flex items-start gap-2.5 rounded-lg px-2 py-1.5"
              >
                <span className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full transition-colors ${done ? "bg-success text-white" : "bg-secondary text-muted-foreground"}`}>
                  {done ? (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 18 }}>
                      <Check size={13} strokeWidth={3} />
                    </motion.span>
                  ) : (
                    s.icon
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{s.title(applicant)}</span>
                  <span className="block truncate text-xs text-muted-foreground">{s.detail(applicant)}</span>
                </span>
              </motion.li>
            );
          })}
        </ol>
        <div className="mt-1 rounded-lg border border-dashed border-border bg-secondary/40 p-2">
          <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Mottatt</p>
          <AnimatePresence>
            {(phase === FULL || phase >= 6) && (
              <motion.div
                initial={{ opacity: 0, y: -14, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}
                className="rounded-md border border-border bg-card px-2.5 py-2 shadow-raised"
              >
                <p className="font-mono text-[10px] text-muted-foreground">{applicant.caseNo}</p>
                <p className="truncate text-xs font-medium">{applicant.project}</p>
                <p className="truncate text-[11px] text-muted-foreground">{applicant.orgName}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function MiniField({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      <span className={`flex h-8 items-center truncate rounded-md border border-input px-2 text-[13px] ${mono ? "font-mono" : ""}`}>
        {value}
        <span className="sr-only">{label}</span>
      </span>
    </label>
  );
}
