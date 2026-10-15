// The concept: a product-led narrative in which every claim is paired with the working product (Schibsted Grotesk,
// a Norwegian face, for the story; the product inside keeps its own Inter).
import { motion, useScroll, useSpring } from "motion/react";
import { ArrowRight, Moon, Sun } from "lucide-react";
import { Toaster } from "../components/overlays";
import { Button } from "../components/ui";
import { applyTheme, showConcept, showDemo, useStore } from "../lib/store";
import { DayStory } from "./DayStory";
import { Economics } from "./Economics";
import { Fit } from "./Fit";
import { Hero } from "./Hero";
import { Modules } from "./Modules";
import { Roadmap } from "./Roadmap";
import { Honest, Trust } from "./Trust";

const NAV: [string, string][] = [
  ["losning", "Løsningen"],
  ["dag", "En dag"],
  ["okonomi", "Økonomi"],
  ["trygghet", "Trygghet"],
  ["plan", "Plan"],
];

function SiteHeader() {
  const theme = useStore((s) => s.theme);
  const isDark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 40 });
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={() => showConcept()} className="flex items-center gap-2 font-display text-[15px] font-bold tracking-tight">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-[13px] text-primary-foreground">C</span>
          <span className="hidden whitespace-nowrap sm:inline">Skreddersydd CRM</span>
        </button>
        <nav aria-label="Seksjoner" className="ml-4 hidden items-center gap-1 md:flex">
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(e) => {
                e.preventDefault();
                showConcept(id);
              }}
              className="rounded-md px-2.5 py-1.5 font-display text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex-1" />
        <button
          type="button"
          aria-label={isDark ? "Lys modus" : "Mørk modus"}
          onClick={(e) => applyTheme(isDark ? "light" : "dark", { x: e.clientX, y: e.clientY })}
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <Button variant="primary" size="sm" icon={<ArrowRight size={15} />} className="flex-row-reverse" onClick={() => showDemo({ page: "today" })}>
          Åpne demoen
        </Button>
      </div>
      <motion.div className="h-0.5 origin-left bg-link" style={{ scaleX: progress }} aria-hidden="true" />
    </header>
  );
}

export function ConceptPage() {
  return (
    <div className="min-h-screen bg-background font-display text-foreground">
      <SiteHeader />
      <main>
        <Hero />
        <Fit />
        <Modules />
        <DayStory />
        <Economics />
        <Trust />
        <Honest />
        <Roadmap />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p>Alle navn, organisasjoner, organisasjonsnumre og tall i demoen er fiktive. Likhet med virkelige virksomheter er tilfeldig.</p>
          <p>
            HubSpot-prisene er veiledende listepriser i USD med årlig binding, eks. mva., fra uavhengige prisoversikter i oktober 2026, omregnet med 10,5 kr per dollar. Sammenlign med deres egen faktura.
          </p>
          <p>Konsept og demo utarbeidet av Vardahei IT, oktober 2026.</p>
        </div>
      </footer>
      <Toaster />
    </div>
  );
}
