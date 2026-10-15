// Opening of the proposal: what we suggest in two sentences, and the product itself right below it.
import { ArrowRight, Monitor } from "lucide-react";
import { useEffect, useState } from "react";
import { showConcept, showDemo } from "../lib/store";
import { TourFrame } from "./Tour";

function useDesktop(): boolean {
  const query = "(min-width: 1024px)";
  const [ok, setOk] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setOk(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return ok;
}

export function Hero() {
  const desktop = useDesktop();
  return (
    <section id="hero" className="border-b border-border bg-wash">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pt-14 pb-14 sm:px-6 lg:pt-20 lg:pb-20">
        <div className="flex max-w-3xl flex-col gap-5">
          <p className="font-sans text-[13px] font-medium text-muted-foreground">Forslag · oktober 2026</p>
          <h1 className="text-[clamp(2rem,4.2vw,3.1rem)] leading-[1.08] font-semibold tracking-[-0.02em]">Et CRM laget for rådgiving, søknadsrunder og arrangementer</h1>
          <p className="max-w-[60ch] text-[clamp(1.02rem,1.4vw,1.15rem)] leading-relaxed text-muted-foreground">
            Vi foreslår å erstatte HubSpot med et eget system som følger arbeidet deres: registeret fra Brønnøysund, skjema fra nettsiden, søknader med ekstern jury, arrangementer og e-post med samtykke. Dere eier
            systemet, og det er ingen lisens per bruker.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => showDemo({ page: "today" })} className="focus-ring inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 font-sans text-[15px] font-medium text-primary-foreground hover:bg-primary/90">
              Åpne demoen <ArrowRight size={16} />
            </button>
            <button type="button" onClick={() => showConcept("kostnader")} className="focus-ring inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 font-sans text-[15px] font-medium hover:bg-accent">
              Se kostnadene
            </button>
          </div>
        </div>
        {desktop ? (
          <div id="omvisning" className="scroll-mt-20">
            <TourFrame />
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 text-[15px] leading-relaxed">
            <Monitor size={18} className="mt-0.5 shrink-0 text-muted-foreground" />
            <p className="text-muted-foreground">Demoen fungerer også på mobil, slik rådgivere og jury vil bruke den ute. Omvisningen med markøren vises på en større skjerm.</p>
          </div>
        )}
      </div>
    </section>
  );
}
