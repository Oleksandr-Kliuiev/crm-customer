// "Slik er det i dag": twelve manual steps through seven tools, each group replaced by one automatic step. The arrows
// draw when the section comes into view; the text is visible at rest.
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Minus } from "lucide-react";
import { useRef, useState } from "react";

const TOOL_HUE: Record<string, number> = { Squarespace: 270, "E-post": 250, HubSpot: 40, "brreg.no": 220, Filer: 90, Excel: 150, Word: 260, PDF: 25 };

const ROWS: { stage: string; manual: [string, string][]; title: string; body: string }[] = [
  {
    stage: "Mottak",
    manual: [
      ["Skjemaet på nettsiden sender søknaden på e-post", "Squarespace"],
      ["Noen kopierer den inn i HubSpot", "HubSpot"],
      ["Firmaopplysninger slås opp og limes inn", "brreg.no"],
      ["Kvitteringen skrives for hånd", "E-post"],
      ["Vedlegget lagres i en mappe", "Filer"],
    ],
    title: "Søknaden kommer rett inn",
    body: "Organisasjon fra Brønnøysund, kontakt uten dubletter og kvittering med saksnummer. Ingen taster noe.",
  },
  {
    stage: "Jury",
    manual: [
      ["Juryen får søknaden på e-post", "E-post"],
      ["Poengene samles i et regneark", "Excel"],
      ["Snittet regnes ut for hånd", "Excel"],
    ],
    title: "Juryen scorer i systemet",
    body: "Gjester logger inn med engangskode, ser bare sine søknader, og det vektede snittet er klart med en gang.",
  },
  {
    stage: "Svar og avtale",
    manual: [
      ["Svarbrevet skrives i Word", "Word"],
      ["Avtalen skrives ut, signeres og scannes", "PDF"],
      ["Den signerte avtalen lastes opp et sted", "Filer"],
    ],
    title: "Svar og avtale med to klikk",
    body: "Svarbrev fra mal og avtale til signering med BankID. Signert PDF havner på organisasjonskortet.",
  },
  {
    stage: "Oppfølging",
    manual: [["Statusen oppdateres i HubSpot, hvis noen husker det", "HubSpot"]],
    title: "Status som holder seg oppdatert",
    body: "Alt havner på samme tidslinje, synlig for hele teamet.",
  },
];

const STATS: [string, string, string][] = [
  ["Manuelle steg per søknad", "12", "3"],
  ["Verktøy", "7", "1"],
  ["Rådgivertid per søknad*", "≈ 60 min", "≈ 15 min"],
];

function Row({ row, index, drawn }: { row: (typeof ROWS)[number]; index: number; drawn: boolean }) {
  const delay = 0.15 + index * 0.35;
  return (
    <div className="grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] md:gap-0">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="eyebrow mb-2">{row.stage}</p>
        <ol className="flex flex-col gap-1.5">
          {row.manual.map(([step, tool]) => (
            <li key={step} className="flex items-start gap-2.5 text-[15px] text-muted-foreground">
              <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
              <span className="min-w-0 flex-1">{step}</span>
              <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 font-sans text-[11px] font-medium text-foreground">
                <span className="size-1.5 rounded-full" style={{ background: `oklch(0.65 0.14 ${TOOL_HUE[tool] ?? 250})` }} />
                {tool}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex justify-center text-link md:block" aria-hidden="true">
        <svg viewBox="0 0 72 24" className="hidden h-6 w-full md:block">
          <motion.path d="M4 12 H62" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" initial={false} animate={{ pathLength: drawn ? 1 : 0 }} transition={{ duration: 0.5, delay }} />
          <motion.path d="M56 6 L64 12 L56 18" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ opacity: drawn ? 1 : 0 }} transition={{ delay: delay + 0.4 }} />
        </svg>
        <ArrowRight size={20} className="rotate-90 md:hidden" />
      </div>
      <motion.div
        className="flex gap-3 rounded-2xl border border-link/40 bg-info-subtle/50 p-4"
        initial={false}
        animate={{ x: drawn ? 0 : 10 }}
        transition={{ type: "spring", stiffness: 220, damping: 22, delay: delay + 0.3 }}
      >
        <motion.span
          className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white"
          initial={false}
          animate={{ scale: drawn ? 1 : 0.6 }}
          transition={{ type: "spring", stiffness: 500, damping: 16, delay: delay + 0.45 }}
        >
          <Check size={15} strokeWidth={3} />
        </motion.span>
        <span>
          <strong className="block text-[17px]">{row.title}</strong>
          <span className="text-[15px] leading-relaxed text-muted-foreground">{row.body}</span>
        </span>
      </motion.div>
    </div>
  );
}

const FEATURES: { id: string; label: string; covered: boolean }[] = [
  { id: "contacts", label: "Kontakter og selskaper", covered: true },
  { id: "forms", label: "Skjema på nettsiden", covered: true },
  { id: "email", label: "E-postutsendelser", covered: true },
  { id: "lists", label: "Lister og segmenter", covered: true },
  { id: "meetings", label: "Møtebooking", covered: true },
  { id: "reports", label: "Rapporter", covered: true },
  { id: "sequences", label: "Salgssekvenser", covered: false },
  { id: "forecast", label: "Salgsprognoser", covered: false },
  { id: "landing", label: "Landingssider og blogg", covered: false },
  { id: "seo", label: "SEO og annonser", covered: false },
  { id: "chat", label: "Chatbot", covered: false },
  { id: "abtest", label: "A/B-testing og lead scoring", covered: false },
];

function HubspotUsage() {
  const [used, setUsed] = useState<Set<string>>(() => new Set(["contacts", "forms", "email", "lists", "meetings"]));
  const uncovered = FEATURES.filter((f) => used.has(f.id) && !f.covered);
  return (
    <div className="grid gap-6 rounded-3xl border border-border bg-card p-6 shadow-raised lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:p-8">
      <div className="flex flex-col gap-3">
        <h3 className="text-[clamp(1.3rem,2.2vw,1.7rem)] leading-tight font-bold tracking-tight">Og så betaler dere for det dere ikke bruker.</h3>
        <p className="text-[15px] text-muted-foreground">Kryss av for det dere faktisk bruker i HubSpot i dag.</p>
        <p className="mt-2 text-[clamp(2.2rem,4vw,3rem)] leading-none font-bold tracking-tight tnum">
          {used.size} <span className="text-muted-foreground">av {FEATURES.length}</span>
        </p>
        <p className="text-sm text-muted-foreground">områder i bruk</p>
        <p className="mt-1 text-sm">
          {uncovered.length ? `Alt dere bruker er med, unntatt ${uncovered.map((f) => f.label.toLowerCase()).join(", ")}. Det vurderer vi sammen.` : "Alt dere har krysset av for, er med i det nye systemet."}
        </p>
      </div>
      <ul className="flex flex-wrap content-start gap-2" aria-label="Funksjoner i HubSpot">
        {FEATURES.map((f) => {
          const on = used.has(f.id);
          return (
            <li key={f.id}>
              <motion.button
                type="button"
                aria-pressed={on}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  const next = new Set(used);
                  if (on) next.delete(f.id);
                  else next.add(f.id);
                  setUsed(next);
                }}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[15px] transition-colors ${on ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground"}`}
              >
                {on ? <Check size={15} strokeWidth={3} /> : <Minus size={15} />}
                {f.label}
              </motion.button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Problem() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });
  const drawn = !!reduce || inView;
  return (
    <section id="i-dag" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-20 sm:px-6 lg:py-28">
        <div className="flex max-w-3xl flex-col gap-4">
          <p className="eyebrow">Slik er det i dag</p>
          <h2 className="text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.05] font-bold tracking-[-0.025em]">Én søknad. Sju verktøy. Tolv manuelle steg.</h2>
          <p className="max-w-[60ch] text-[18px] leading-relaxed text-muted-foreground">
            Kjenner dere dere igjen? Slik går en søknad ofte gjennom et CRM som er laget for salg, ikke for søknadsrunder.
          </p>
        </div>
        <div className="hidden grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] font-display text-sm font-semibold md:grid">
          <span className="text-muted-foreground">I dag</span>
          <span />
          <span className="text-link">Med eget CRM</span>
        </div>
        <div ref={ref} className="-mt-6 flex flex-col gap-4">
          {ROWS.map((row, i) => (
            <Row key={row.stage} row={row} index={i} drawn={drawn} />
          ))}
        </div>
        <dl className="grid gap-4 sm:grid-cols-3">
          {STATS.map(([label, before, after]) => (
            <div key={label} className="flex flex-col gap-2 rounded-2xl bg-secondary/60 p-5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="flex items-baseline gap-3 text-[clamp(1.5rem,2.6vw,2rem)] leading-none font-bold tracking-tight">
                <span className="text-muted-foreground line-through decoration-2">{before}</span>
                <ArrowRight size={20} className="self-center text-muted-foreground" />
                <span>{after}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="-mt-6 text-xs text-muted-foreground">
          * Anslag. Vurderingen, svaret og oppfølgingen gjør rådgiveren fortsatt selv, men uten å kopiere mellom verktøy.
        </p>
        <HubspotUsage />
      </div>
    </section>
  );
}
