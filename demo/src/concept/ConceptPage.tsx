// The proposal, told calmly: what we suggest and the product itself, the modules, why a system of their own, the
// costs, the plan, questions and answers, and the next steps.
import { ArrowRight, Moon, Sun } from "lucide-react";
import { applyTheme, showConcept, showDemo, useStore } from "../lib/store";
import { Comparison } from "./Comparison";
import { Economics } from "./Economics";
import { Hero } from "./Hero";
import { Modules } from "./Modules";
import { NextSteps } from "./NextSteps";
import { Objections } from "./Objections";
import { Offer } from "./Offer";

const NAV: [string, string][] = [
  ["systemet", "Systemet"],
  ["hvorfor", "Hvorfor"],
  ["kostnader", "Kostnader"],
  ["plan", "Plan"],
  ["sporsmal", "Spørsmål"],
  ["neste-steg", "Neste steg"],
];

function SiteHeader() {
  const theme = useStore((s) => s.theme);
  const isDark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={() => showConcept()} className="focus-ring flex items-center gap-2 rounded-md font-sans text-[14px] font-semibold">
          <span className="inline-flex size-7 items-center justify-center rounded-md bg-foreground text-[12px] text-background">C</span>
          <span className="hidden whitespace-nowrap sm:inline">Forslag: eget CRM</span>
        </button>
        <nav aria-label="Seksjoner" className="ml-4 hidden items-center gap-0.5 lg:flex">
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(e) => {
                e.preventDefault();
                showConcept(id);
              }}
              className="focus-ring rounded-md px-2.5 py-1.5 font-sans text-[14px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex-1" />
        <button
          type="button"
          aria-label={isDark ? "Lys modus" : "Mørk modus"}
          onClick={() => applyTheme(isDark ? "light" : "dark")}
          className="focus-ring inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          {isDark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <button type="button" onClick={() => showDemo({ page: "today" })} className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 font-sans text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Åpne demoen <ArrowRight size={15} />
        </button>
      </div>
    </header>
  );
}

export function ConceptPage() {
  return (
    <div className="min-h-screen bg-background font-display text-foreground">
      <SiteHeader />
      <main>
        <Hero />
        <Modules />
        <Comparison />
        <Economics />
        <Offer />
        <Objections />
        <NextSteps />
      </main>
      <footer>
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p>Alle navn, organisasjoner, organisasjonsnumre og tall i demoen er fiktive. Likhet med virkelige virksomheter er tilfeldig.</p>
          <p>Priser er oppgitt eks. mva. HubSpot-prisene er veiledende listepriser fra uavhengige prisoversikter i oktober 2026. Sammenlign med deres egen faktura.</p>
          <p>Forslag og demo utarbeidet av Vardahei IT, oktober 2026.</p>
        </div>
      </footer>
    </div>
  );
}
