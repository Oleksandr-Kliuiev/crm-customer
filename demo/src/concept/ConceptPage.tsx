// The proposal as a story: provocation → today's pain → the real product working on its own → what it pays back →
// what it is → the doubts answered → how it is made safe → the decision. Schibsted Grotesk (a Norwegian face) for
// the story; the product inside keeps its own Inter.
import { motion, useMotionValueEvent, useScroll, useSpring } from "motion/react";
import { ArrowRight, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { applyTheme, showConcept, showDemo, useStore } from "../lib/store";
import { Economics } from "./Economics";
import { FinalCta } from "./FinalCta";
import { Hero } from "./Hero";
import { Modules } from "./Modules";
import { Objections } from "./Objections";
import { Offer } from "./Offer";
import { Problem } from "./Problem";
import { Tour } from "./Tour";

const NAV: [string, string][] = [
  ["i-dag", "I dag"],
  ["aksjon", "Se det i aksjon"],
  ["gevinst", "Gevinst"],
  ["losning", "Løsningen"],
  ["sporsmal", "Spørsmål"],
  ["plan", "Plan"],
];

function SiteHeader() {
  const theme = useStore((s) => s.theme);
  const isDark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 40 });
  // Over the dark sections (data-night) the bar is part of the night; elsewhere it is the light page bar.
  const [onNight, setOnNight] = useState(true);
  useMotionValueEvent(scrollY, "change", () => {
    const nights = document.querySelectorAll<HTMLElement>("[data-night]");
    setOnNight([...nights].some((el) => {
      const r = el.getBoundingClientRect();
      return r.top < 56 && r.bottom > 56;
    }));
  });
  return (
    <header className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-300 ${onNight ? "border-night-line bg-night/75 text-night-fg" : "border-border bg-background/85 text-foreground"}`}>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <button type="button" onClick={() => showConcept()} className="flex items-center gap-2 font-display text-[15px] font-bold tracking-tight">
          <span className={`inline-flex size-7 items-center justify-center rounded-lg text-[13px] ${onNight ? "bg-glow text-glow-fg" : "bg-primary text-primary-foreground"}`}>C</span>
          <span className="hidden whitespace-nowrap sm:inline">Skreddersydd CRM</span>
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
              className={`rounded-md px-2.5 py-1.5 font-display text-sm transition-colors ${onNight ? "text-night-muted hover:bg-night-raised hover:text-night-fg" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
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
          className={`inline-flex size-9 items-center justify-center rounded-lg ${onNight ? "text-night-muted hover:bg-night-raised hover:text-night-fg" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button
          type="button"
          onClick={() => showDemo({ page: "today" })}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 font-display text-sm font-semibold ${onNight ? "bg-glow text-glow-fg" : "bg-primary text-primary-foreground"}`}
        >
          Prøv demoen <ArrowRight size={15} />
        </button>
      </div>
      <motion.div className="h-0.5 origin-left bg-glow" style={{ scaleX: progress }} aria-hidden="true" />
    </header>
  );
}

export function ConceptPage() {
  return (
    <div className="min-h-screen bg-background font-display text-foreground">
      <SiteHeader />
      <main>
        <div id="hero">
          <Hero />
        </div>
        <Problem />
        <Tour />
        <Economics />
        <Modules />
        <Objections />
        <Offer />
        <FinalCta />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p>Alle navn, organisasjoner, organisasjonsnumre og tall i demoen er fiktive. Likhet med virkelige virksomheter er tilfeldig.</p>
          <p>Priser er oppgitt eks. mva. HubSpot-prisene er veiledende listepriser fra uavhengige prisoversikter i oktober 2026. Sammenlign med deres egen faktura.</p>
          <p>Forslag og demo utarbeidet av Vardahei IT, oktober 2026.</p>
        </div>
      </footer>
    </div>
  );
}
