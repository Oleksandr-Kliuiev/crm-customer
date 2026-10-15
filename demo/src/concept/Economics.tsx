// "Hva dere får igjen": money and time. The client's own figures drive it; every assumption is visible and movable.
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Ticker } from "../components/ui";
import { compute, DEFAULTS, type Inputs, PRESETS, USD_NOK } from "../lib/economics";
import { fmtKr, fmtNumber } from "../lib/format";
import { CostChart } from "./CostChart";

function Slider({ id, label, value, min, max, step, onChange, format }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3 text-[15px]">
        <span>{label}</span>
        <span className="font-semibold tnum">{format(value)}</span>
      </span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--link)]" />
    </label>
  );
}

function Group({ title, children, open: initial = true }: { title: string; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4 first:border-0 first:pt-0">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center justify-between text-left text-sm font-semibold">
        {title}
        <motion.span animate={{ rotate: open ? 180 : 0 }}>
          <ChevronDown size={16} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex flex-col gap-4 overflow-hidden">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Economics() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS);
  const r = useMemo(() => compute(inp), [inp]);
  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => setInp((x) => ({ ...x, [k]: v }));
  const months = inp.years * 12;
  const cheaper = r.hubspotMonthly > r.ownMonthly;
  const kr = (v: number) => fmtKr(v, "nb");

  return (
    <section id="gevinst" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-20 sm:px-6 lg:py-28">
        <div className="flex max-w-3xl flex-col gap-4">
          <p className="eyebrow">Hva dere får igjen</p>
          <h2 className="text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.05] font-bold tracking-[-0.025em]">Penger tilbake hvert år. Og tid til gründerne.</h2>
          <p className="max-w-[60ch] text-[18px] leading-relaxed text-muted-foreground">
            Tallene under er eksempler. Legg inn deres egne, så ser dere regnestykket for dere, i kroner og i timer.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
          <div className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-raised">
            <Group title="HubSpot i dag">
              <div role="radiogroup" aria-label="HubSpot i dag" className="flex flex-col gap-1.5">
                {PRESETS.map((p) => {
                  const on = inp.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set("preset", p.id)}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[15px] transition-colors ${on ? "border-link" : "border-border hover:bg-accent/60"}`}
                    >
                      <span className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-link" : "border-input"}`}>{on && <motion.span layoutId="preset-dot" className="size-2 rounded-full bg-link" />}</span>
                      <span className="min-w-0 flex-1 font-medium">{p.label}</span>
                      <span className="text-sm text-muted-foreground tnum">{p.id === "invoice" ? "egne tall" : `${kr(p.usdPerMonth * USD_NOK)}/mnd`}</span>
                    </button>
                  );
                })}
              </div>
              {inp.preset === "invoice" && (
                <label htmlFor="inv" className="flex flex-col gap-1.5 text-[15px]">
                  Årlig kostnad i dag (kr, eks. mva.)
                  <input id="inv" type="number" inputMode="numeric" min={0} step={10000} value={inp.invoicePerYear} onChange={(e) => set("invoicePerYear", Math.max(0, Number(e.target.value)))} className="h-11 rounded-xl border border-input bg-transparent px-3 text-base tnum" />
                </label>
              )}
            </Group>
            <Group title="Deres arbeid per år">
              <Slider id="apps" label="Søknader" value={inp.appsPerYear} min={0} max={300} step={10} onChange={(v) => set("appsPerYear", v)} format={(v) => fmtNumber(v, "nb")} />
              <Slider id="events" label="Arrangementer" value={inp.eventsPerYear} min={0} max={80} step={1} onChange={(v) => set("eventsPerYear", v)} format={(v) => fmtNumber(v, "nb")} />
              <Slider id="orgs" label="Nye virksomheter i registeret" value={inp.orgsPerYear} min={0} max={500} step={10} onChange={(v) => set("orgsPerYear", v)} format={(v) => fmtNumber(v, "nb")} />
            </Group>
            <Group title="Forutsetninger for tid" open={false}>
              <Slider id="mpa" label="Spart per søknad" value={inp.minutesPerApp} min={10} max={120} step={5} onChange={(v) => set("minutesPerApp", v)} format={(v) => `${v} min`} />
              <Slider id="hpe" label="Spart per arrangement" value={inp.hoursPerEvent} min={0.5} max={8} step={0.5} onChange={(v) => set("hoursPerEvent", v)} format={(v) => `${fmtNumber(v, "nb", v % 1 ? 1 : 0)} t`} />
              <Slider id="mpo" label="Spart per ny virksomhet" value={inp.minutesPerOrg} min={1} max={20} step={1} onChange={(v) => set("minutesPerOrg", v)} format={(v) => `${v} min`} />
              <Slider id="irate" label="Intern timekostnad" value={inp.internalRate} min={300} max={1200} step={50} onChange={(v) => set("internalRate", v)} format={kr} />
            </Group>
            <Group title="Eget CRM" open={false}>
              <Slider id="inv-cost" label="Investering, engangs (eks. mva.)" value={inp.investment} min={100_000} max={400_000} step={10_000} onChange={(v) => set("investment", v)} format={kr} />
              <Slider id="maint" label="Vedlikehold per måned" value={inp.maintHours} min={4} max={16} step={1} onChange={(v) => set("maintHours", v)} format={(v) => `${v} t`} />
              <Slider id="rate" label="Timepris vedlikehold" value={inp.rate} min={600} max={1200} step={50} onChange={(v) => set("rate", v)} format={kr} />
              <p className="text-xs leading-relaxed text-muted-foreground">Drift (server, sikkerhetskopier, e-post, KI) ≈ {kr(inp.runPerMonth)} per måned. BankID-signering betales per signatur i begge tilfeller.</p>
            </Group>
          </div>

          {/* On phones the answer comes first; the assumptions follow. */}
          <div className="order-first flex min-w-0 flex-col gap-4 lg:order-none">
            <div className="grid overflow-hidden rounded-3xl bg-night text-night-fg sm:grid-cols-2">
              <div className="flex flex-col gap-2 p-6 sm:border-r sm:border-night-line">
                <span className="text-sm text-night-muted">Spart i kroner per år</span>
                <span className={`text-[clamp(2.2rem,4.2vw,3.2rem)] leading-none font-bold tracking-tight ${r.cashPerYear > 0 ? "text-glow" : "text-night-fg"}`}>
                  <Ticker value={Math.max(0, r.cashPerYear)} lang="nb" format={kr} />
                </span>
                <span className="text-sm text-night-muted">
                  HubSpot {kr(r.hubspotMonthly)} − eget CRM {kr(r.ownMonthly)} per måned
                </span>
              </div>
              <div className="flex flex-col gap-2 border-t border-night-line p-6 sm:border-t-0">
                <span className="text-sm text-night-muted">Frigjort tid per år</span>
                <span className="text-[clamp(2.2rem,4.2vw,3.2rem)] leading-none font-bold tracking-tight">
                  <Ticker value={r.hoursSaved} lang="nb" format={(v) => `${fmtNumber(v, "nb")} t`} />
                </span>
                <span className="text-sm text-night-muted">
                  ≈ {fmtNumber(r.weeksSaved, "nb", 1)} arbeidsuker mer med gründerne · verdt {kr(r.timeValuePerYear)}
                </span>
              </div>
            </div>
            <div className="rounded-3xl border border-border bg-card p-5 shadow-raised">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[15px] font-semibold">Samlet kostnad over {inp.years} år</p>
                <div className="flex gap-1 rounded-lg bg-secondary p-0.5 text-sm">
                  {([3, 5] as const).map((y) => (
                    <button key={y} type="button" onClick={() => set("years", y)} className={`rounded-md px-2.5 py-1 ${inp.years === y ? "bg-background font-semibold shadow-raised" : "text-muted-foreground"}`}>
                      {y} år
                    </button>
                  ))}
                </div>
              </div>
              <CostChart r={r} years={inp.years} />
            </div>
            <motion.p key={`${cheaper}-${r.breakEvenMonth}-${r.breakEvenWithTime}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-[17px] leading-relaxed">
              {cheaper && r.breakEvenMonth !== null && r.breakEvenMonth <= months ? (
                <>
                  Investeringen er tjent inn etter <strong>{r.breakEvenMonth} måneder</strong>
                  {r.breakEvenWithTime !== null && r.breakEvenWithTime < r.breakEvenMonth && <> ({r.breakEvenWithTime} når den frigjorte tiden regnes med)</>}. Over {inp.years} år sparer dere{" "}
                  <strong>{kr(r.savings)}</strong> og eier systemet.
                </>
              ) : r.breakEvenWithTime !== null ? (
                <>
                  I kroner tar det lenger tid, men med den frigjorte tiden er investeringen tjent inn etter <strong>{r.breakEvenWithTime} måneder</strong>.
                </>
              ) : (
                "Med disse tallene er HubSpot rimeligst. Da handler valget om funksjonene dere trenger."
              )}
            </motion.p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          HubSpot-tallene er veiledende listepriser (USD, årlig binding, eks. mva.) fra uavhengige prisoversikter i oktober 2026, omregnet med {fmtNumber(USD_NOK, "nb", 1)} kr per dollar; engangsgebyrer er
          ikke tatt med. Tidsanslagene er forutsetninger dere kan endre. Investering og vedlikehold er eksempler til tilbudet foreligger.
        </p>
      </div>
    </section>
  );
}
