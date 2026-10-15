// The close: one decision, one date, one next step — on the same fjord night as the hero.
import { ArrowRight, ArrowUp } from "lucide-react";
import { showConcept, showDemo } from "../lib/store";
import { Contours } from "./Contours";

export function FinalCta() {
  return (
    <section data-night className="relative isolate overflow-hidden bg-night text-night-fg">
      <Contours />
      <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-4 py-24 sm:px-6 lg:py-32">
        <h2 className="max-w-4xl text-[clamp(2.4rem,5.6vw,4.6rem)] leading-[1.02] font-bold tracking-[-0.03em]">
          Si ja innen 23. oktober.
          <span className="mt-2 block text-glow">Første versjon er i bruk i uke 49.</span>
        </h2>
        <p className="max-w-[56ch] text-[clamp(1.05rem,1.5vw,1.25rem)] leading-relaxed text-night-muted">
          Vi trenger svar på noen spørsmål og en kontaktperson hos IT. Resten tar vi oss av, og HubSpot sies opp først når dere er trygge.
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => showDemo({ page: "today" })} className="inline-flex h-12 items-center gap-2 rounded-xl bg-glow px-6 font-display text-[16px] font-semibold text-glow-fg shadow-overlay transition-transform hover:-translate-y-0.5">
            Prøv demoen selv <ArrowRight size={18} />
          </button>
          <button type="button" onClick={() => showConcept("aksjon")} className="inline-flex h-12 items-center gap-2 rounded-xl border border-night-line px-6 font-display text-[16px] font-semibold text-night-fg transition-colors hover:bg-night-raised">
            Se arbeidsdagen igjen <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}
