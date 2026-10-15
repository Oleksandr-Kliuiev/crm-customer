// Economics: the client's own numbers drive the comparison. Defaults are an example scenario, labelled as such.
import { motion } from "motion/react";
import { type ReactNode, useMemo, useState } from "react";
import { Segmented, Ticker } from "../components/ui";
import { compute, DEFAULTS, type Inputs, PRESETS, USD_NOK } from "../lib/economics";
import { fmtKr, fmtNumber } from "../lib/format";
import { CostChart } from "./CostChart";

function Slider({ id, label, value, min, max, step, onChange, format }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="font-semibold tnum">{format(value)}</span>
      </span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--link)]" />
    </label>
  );
}

function Stat({ label, children, tone }: { label: string; children: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-2xl font-bold tracking-tight ${tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : ""}`}>{children}</span>
    </div>
  );
}

export function Economics() {
  const [inp, setInp] = useState<Inputs>(DEFAULTS);
  const r = useMemo(() => compute(inp), [inp]);
  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => setInp((x) => ({ ...x, [k]: v }));
  const preset = PRESETS.find((p) => p.id === inp.preset)!;
  const months = inp.years * 12;
  const cheaper = r.hubspotMonthly > r.ownMonthly;

  return (
    <section id="okonomi" className="scroll-mt-16 border-b border-border bg-wash">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 lg:py-20">
        <div className="flex max-w-3xl flex-col gap-3">
          <p className="eyebrow">Økonomi</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">Ingen lisens per bruker. Regn på det med deres egen faktura.</h2>
          <p className="text-[17px] leading-relaxed text-muted-foreground">
            Eget CRM koster en engangsinvestering pluss drift og vedlikehold. Tallene under er et eksempel; velg «Deres faktura» og legg inn det dere faktisk betaler.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
          <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-raised">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">HubSpot i dag</span>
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
                      className={`relative flex items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${on ? "border-link" : "border-border hover:bg-accent/60"}`}
                    >
                      <span className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-link" : "border-input"}`}>
                        {on && <motion.span layoutId="preset-dot" className="size-2 rounded-full bg-link" />}
                      </span>
                      <span className="min-w-0 flex-1 font-medium">{p.label}</span>
                      <span className="text-muted-foreground tnum">{p.id === "invoice" ? "egne tall" : `${fmtKr(p.usdPerMonth * USD_NOK, "nb")}/mnd`}</span>
                    </button>
                  );
                })}
              </div>
              {inp.preset === "invoice" ? (
                <label htmlFor="inv" className="flex flex-col gap-1.5 text-sm">
                  Årlig kostnad i dag (kr, eks. mva.)
                  <input
                    id="inv"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={10000}
                    value={inp.invoicePerYear}
                    onChange={(e) => set("invoicePerYear", Math.max(0, Number(e.target.value)))}
                    className="h-10 rounded-lg border border-input bg-transparent px-3 text-base tnum"
                  />
                </label>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {preset.detail}: ${fmtNumber(preset.usdPerMonth, "nb")} per måned ≈ {fmtKr(preset.usdPerMonth * USD_NOK, "nb")}.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-4 border-t border-border pt-4">
              <span className="text-sm font-semibold">Eget CRM</span>
              <Slider id="inv-cost" label="Investering, engangs (eks. mva.)" value={inp.investment} min={100_000} max={400_000} step={10_000} onChange={(v) => set("investment", v)} format={(v) => fmtKr(v, "nb")} />
              <Slider id="maint" label="Vedlikehold per måned" value={inp.maintHours} min={4} max={16} step={1} onChange={(v) => set("maintHours", v)} format={(v) => `${v} t`} />
              <Slider id="rate" label="Timepris vedlikehold" value={inp.rate} min={600} max={1200} step={50} onChange={(v) => set("rate", v)} format={(v) => fmtKr(v, "nb")} />
              <p className="text-xs leading-relaxed text-muted-foreground">Drift: server, sikkerhetskopier, e-post og KI ≈ {fmtKr(inp.runPerMonth, "nb")} per måned. BankID-signering betales per signatur i begge tilfeller og er holdt utenfor.</p>
            </div>
            <div className="flex items-center gap-3 border-t border-border pt-4 text-sm">
              Periode
              <Segmented label="years" value={String(inp.years) as "3" | "5"} onChange={(v) => set("years", Number(v) as 3 | 5)} options={[{ value: "3", label: "3 år" }, { value: "5", label: "5 år" }]} />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Stat label="Per måned i dag">{fmtKr(r.hubspotMonthly, "nb")}</Stat>
              <Stat label="Per måned med eget CRM">{fmtKr(r.ownMonthly, "nb")}</Stat>
              <Stat label={`Spart over ${inp.years} år`} tone={r.savings > 0 ? "good" : "bad"}>
                <Ticker value={r.savings} lang="nb" format={(v) => fmtKr(v, "nb")} />
              </Stat>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-raised">
              <CostChart r={r} years={inp.years} />
            </div>
            <motion.p key={String(cheaper) + String(r.breakEvenMonth)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-[15px] leading-relaxed text-muted-foreground">
              {cheaper && r.breakEvenMonth !== null && r.breakEvenMonth <= months
                ? `Investeringen er tjent inn etter ${r.breakEvenMonth} måneder. Deretter sparer dere ${fmtKr(r.hubspotMonthly - r.ownMonthly, "nb")} i måneden, og dere eier systemet.`
                : cheaper
                  ? `Med disse tallene tar det ${r.breakEvenMonth} måneder å tjene inn investeringen, lenger enn perioden som vises.`
                  : "Med disse tallene er HubSpot rimeligst. Da handler valget om funksjonene dere trenger, ikke om pris."}
            </motion.p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          HubSpot-tallene er veiledende listepriser (USD, årlig binding, eks. mva.) fra uavhengige prisoversikter i oktober 2026, omregnet med {fmtNumber(USD_NOK, "nb", 1)} kr per dollar; engangsgebyrer for oppstart er ikke tatt med.
          Vedlikehold dekker oppdateringer, sikkerhet, sikkerhetskopier og små forbedringer.
        </p>
      </div>
    </section>
  );
}
