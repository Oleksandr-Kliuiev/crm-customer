// Small product scenes for "En dag i systemet". Each plays once when it mounts; reduced motion shows the end state.
import { motion } from "motion/react";
import { Building, Check, FileText, Loader, Mail, ShieldCheck, SquareKanban, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Ticker } from "../components/ui";

const pop = { type: "spring", stiffness: 520, damping: 22 } as const;

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl leading-none font-semibold">{value}</span>
      <span className="truncate text-[11px] text-muted-foreground">{sub}</span>
    </div>
  );
}

export function TodayScene() {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">God morgen, Kari</p>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile label="Nye søknader" value={<Ticker value={3} start={0} lang="nb" />} sub="S-2026-0118 kom 07:42" />
        <Tile label="Oppgaver i dag" value={<Ticker value={4} start={0} lang="nb" />} sub="Ring Ingrid Haugland" />
        <Tile label="Frokostmøte i morgen" value={<Ticker value={38} start={0} lang="nb" />} sub="av 50 · 6 på venteliste" />
        <Tile label="Til signering" value={<Ticker value={3} start={0} lang="nb" />} sub="BankID · innstilte søknader" />
      </div>
    </div>
  );
}

const INTAKE: [ReactNode, string][] = [
  [<FileText key="f" size={13} />, "Innsending fra nettsiden"],
  [<Building key="b" size={13} />, "Fjordglans Akvakultur AS fra Brreg"],
  [<UserRound key="u" size={13} />, "Kontakt: Kristin Seim, ingen dublett"],
  [<Mail key="m" size={13} />, "Kvittering sendt · S-2026-0119"],
  [<SquareKanban key="k" size={13} />, "Kort i «Mottatt»"],
];

export function IntakeScene() {
  return (
    <ol className="flex flex-col gap-2">
      {INTAKE.map(([icon, label], i) => (
        <motion.li key={label} className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 text-sm" initial={{ opacity: 0.35 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 + i * 0.45 }}>
          <motion.span className="inline-flex size-6 items-center justify-center rounded-full bg-success text-white" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...pop, delay: 0.35 + i * 0.45 }}>
            <Check size={13} strokeWidth={3} />
          </motion.span>
          <span className="text-muted-foreground">{icon}</span>
          {label}
        </motion.li>
      ))}
    </ol>
  );
}

const SCORES = [4, 5, 4, 3];
const LABELS = ["Markedspotensial", "Team", "Innovasjon", "Bærekraft"];

export function JuryScene() {
  return (
    <div className="mx-auto w-full max-w-[260px] rounded-[1.6rem] border border-border bg-card p-2 shadow-overlay">
      <div className="flex flex-col gap-3 rounded-[1.2rem] border border-border bg-background p-3">
        <p className="text-xs text-muted-foreground">Mine vurderinger · 3 av 5 levert</p>
        <p className="text-sm font-semibold">Havbris Analyse AS</p>
        {LABELS.map((l, ci) => (
          <div key={l} className="flex flex-col gap-1">
            <span className="text-[11px] font-medium">{l}</span>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <motion.span
                  key={n}
                  className="flex h-6 items-center justify-center rounded border text-[11px] font-semibold"
                  initial={{ backgroundColor: "rgba(0,0,0,0)" }}
                  animate={n === SCORES[ci] ? { backgroundColor: "var(--primary)", color: "var(--primary-foreground)", scale: [1, 1.15, 1] } : {}}
                  transition={{ delay: 0.4 + ci * 0.55, duration: 0.3 }}
                >
                  {n}
                </motion.span>
              ))}
            </div>
          </div>
        ))}
        <motion.p className="text-xs font-medium" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.8 }}>
          Vektet snitt 4,1 · levert ✓
        </motion.p>
      </div>
    </div>
  );
}

const SIGN = ["Sendt til signering", "Åpnet av mottaker", "Signert av daglig leder", "Signert av alle · PDF arkivert"];

export function SignScene() {
  return (
    <ol className="flex flex-col gap-0">
      {SIGN.map((s, i) => (
        <li key={s} className="relative flex gap-3 pb-4 last:pb-0">
          {i < SIGN.length - 1 && (
            <span className="absolute top-7 bottom-0 left-[13px] w-0.5 overflow-hidden bg-border">
              <motion.span className="block w-full bg-success" initial={{ height: 0 }} animate={{ height: "100%" }} transition={{ delay: 0.6 + i * 0.8, duration: 0.5 }} />
            </span>
          )}
          <motion.span className="relative z-10 inline-flex size-7 items-center justify-center rounded-full border-2 border-success bg-success text-white" initial={{ scale: 0.4, opacity: 0.3 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...pop, delay: 0.3 + i * 0.8 }}>
            <Check size={13} strokeWidth={3} />
          </motion.span>
          <span className="pt-1 text-sm font-medium">{s}</span>
        </li>
      ))}
      <motion.li className="mt-3 flex items-center gap-2 rounded-lg bg-success-subtle px-3 py-2 text-xs text-success-subtle-foreground" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3.5 }}>
        <ShieldCheck size={14} /> BankID · 2 av 2 har signert
      </motion.li>
    </ol>
  );
}

const GUESTS = ["Ingrid Haugland", "Lars Tveit", "Nora Berge", "Henrik Fosse", "Sigrid Helland"];

export function CheckinScene() {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between rounded-lg bg-secondary px-3 py-2 text-sm font-medium">
        Frokostmøte · Kaihuset
        <span className="tnum">
          <Ticker value={27} start={22} lang="nb" /> av 38 møtt
        </span>
      </div>
      {GUESTS.map((g, i) => (
        <motion.div key={g} className="flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm" initial={{ borderColor: "var(--border)" }} animate={{ borderColor: "var(--success)" }} transition={{ delay: 0.5 + i * 0.5 }}>
          <span className="flex-1 font-medium">{g}</span>
          <motion.span className="inline-flex size-7 items-center justify-center rounded-full bg-success text-white" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...pop, delay: 0.5 + i * 0.5 }}>
            <Check size={14} strokeWidth={3} />
          </motion.span>
        </motion.div>
      ))}
    </div>
  );
}

const DIST = [0, 1, 2, 6, 10];

export function EvalScene() {
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-sm">
        <Loader size={14} className="text-info" /> Sendt kl. 17:00 til 27 deltakere · 19 svar
      </p>
      <div className="flex h-36 items-end gap-3 rounded-xl border border-border bg-card p-4">
        {DIST.map((n, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <motion.span className="w-full rounded-t bg-chart-1" initial={{ height: 0 }} animate={{ height: `${(n / 10) * 88}px` }} transition={{ type: "spring", stiffness: 90, damping: 15, delay: 0.3 + i * 0.12 }} />
            <span className="text-[11px] text-muted-foreground">{i + 1}</span>
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Snitt 4,3 av 5 · 89 % vil anbefale arrangementet</p>
    </div>
  );
}
