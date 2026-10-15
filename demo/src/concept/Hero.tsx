// Hero: the provocation, the promise and the proof — on fjord night, with the one bold accent of the page.
import { ArrowDown, ArrowRight } from "lucide-react";
import { compute, DEFAULTS } from "../lib/economics";
import { fmtNumber } from "../lib/format";
import { showConcept, showDemo } from "../lib/store";
import { Contours } from "./Contours";
import { HeroAssemble } from "./HeroAssemble";

const hours = Math.round(compute(DEFAULTS).hoursSaved / 10) * 10;

const PROOF: [string, string][] = [
  ["1 system", "i stedet for sju verktøy"],
  ["0 kr", "i lisens per bruker"],
  [`≈ ${fmtNumber(hours, "nb")} timer`, "frigjort hvert år*"],
  ["Uke 49", "første versjon i bruk"],
];

export function Hero() {
  return (
    <section data-night className="relative isolate overflow-hidden bg-night text-night-fg">
      <Contours />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-24 lg:pb-20">
        <div className="flex flex-col gap-7">
          <p className="font-display text-xs font-semibold tracking-[0.12em] text-glow uppercase">Forslag · nytt CRM · oktober 2026</p>
          <h1 className="text-[clamp(2.4rem,5.6vw,4.6rem)] leading-[1.02] font-bold tracking-[-0.03em]">
            Dere er ikke et salgsteam.
            <span className="mt-2 block text-night-muted">
              Hvorfor betaler dere for et <span className="text-glow">salgsverktøy</span>?
            </span>
          </h1>
          <p className="max-w-[54ch] text-[clamp(1.05rem,1.5vw,1.2rem)] leading-relaxed text-night-muted">
            Vi bygger et CRM for det dere faktisk gjør: rådgiving, søknadsrunder med jury og arrangementer. Det er laget rundt arbeidet deres, dere eier
            det, og det koster ingenting per bruker.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => showConcept("aksjon")}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-glow px-6 font-display text-[16px] font-semibold text-glow-fg shadow-overlay transition-transform hover:-translate-y-0.5"
            >
              Se det i aksjon <ArrowDown size={18} />
            </button>
            <button
              type="button"
              onClick={() => showDemo({ page: "today" })}
              className="inline-flex h-12 items-center gap-2 rounded-xl border border-night-line px-6 font-display text-[16px] font-semibold text-night-fg transition-colors hover:bg-night-raised"
            >
              Prøv demoen selv <ArrowRight size={18} />
            </button>
          </div>
        </div>
        <HeroAssemble />
      </div>
      <div className="relative border-t border-night-line">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
          {PROOF.map(([value, label]) => (
            <div key={label} className="flex flex-col gap-1">
              <dt className="order-2 text-sm text-night-muted">{label}</dt>
              <dd className="order-1 text-[clamp(1.6rem,2.6vw,2.2rem)] leading-none font-bold tracking-tight">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mx-auto max-w-6xl px-4 pb-6 text-xs text-night-muted sm:px-6">* Anslag med eksempeltallene i kalkulatoren lenger ned: 80 søknader, 20 arrangementer og 100 nye virksomheter i året.</p>
      </div>
    </section>
  );
}
