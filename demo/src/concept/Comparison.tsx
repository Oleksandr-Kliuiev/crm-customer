// Why a system of their own: what HubSpot is built for next to what the work needs, written plainly, and a small
// check of which HubSpot features are actually in use.
import { Check, Minus } from "lucide-react";
import { useState } from "react";

const ROWS: [string, string, string][] = [
  ["Registeret", "Kontakter og selskaper; opplysninger fra Brønnøysund legges inn for hånd eller via tilleggsapper.", "Organisasjoner hentes fra Brønnøysund ved opprettelse og holdes oppdatert hver natt."],
  ["Søknadsrunder", "Ikke innebygd. Jury, poeng og habilitet løses med skjema, e-post og regneark.", "Søknadstavle med eksterne jurymedlemmer, kriterier, habilitet og vektet snitt."],
  ["Arrangementer", "Påmelding via skjema; venteliste, innsjekk og evaluering krever egne verktøy.", "Påmelding, venteliste som rykker opp, innsjekk ved døren og evaluering etterpå."],
  ["Avtaler", "E-signatur finnes, men ikke BankID uten tillegg.", "BankID-signering fra kortet; signert PDF arkiveres på organisasjonen."],
  ["Pris", "Per bruker og per kontaktnivå, også for funksjoner som ikke brukes.", "Ingen lisens per bruker. Fast drift og vedlikehold."],
  ["Eierskap", "Dataene ligger hos leverandøren og kan eksporteres.", "Kode og data er deres, lagret i EU."],
];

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
  { id: "scoring", label: "Lead scoring", covered: false },
];

export function Comparison() {
  const [used, setUsed] = useState<Set<string>>(() => new Set(["contacts", "forms", "email", "lists", "meetings"]));
  const uncovered = FEATURES.filter((f) => used.has(f.id) && !f.covered);
  return (
    <section id="hvorfor" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 lg:py-24">
        <div className="flex max-w-3xl flex-col gap-3">
          <h2 className="text-[clamp(1.6rem,3vw,2.2rem)] leading-tight font-semibold tracking-[-0.015em]">Hvorfor et eget system</h2>
          <p className="max-w-[62ch] text-[16px] leading-relaxed text-muted-foreground">
            HubSpot er bygget for salgs- og markedsteam. Det dere gjør mest, rådgiving, søknadsrunder og arrangementer, må i dag delvis løses ved siden av. Et eget system kan følge arbeidet i stedet.
          </p>
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="hidden grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-b border-border bg-secondary/50 px-5 py-2.5 font-sans text-xs font-medium text-muted-foreground md:grid">
            <span>Behov</span>
            <span>I HubSpot</span>
            <span>I eget system</span>
          </div>
          <ul className="divide-y divide-border">
            {ROWS.map(([need, now, next]) => (
              <li key={need} className="grid gap-1.5 px-5 py-4 text-[15px] leading-relaxed md:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)] md:gap-4">
                <span className="font-medium">{need}</span>
                <span className="text-muted-foreground">{now}</span>
                <span>{next}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-6 rounded-xl border border-border bg-card p-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] lg:p-6">
          <div className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold">Hva bruker dere i HubSpot i dag?</h3>
            <p className="text-[15px] text-muted-foreground">Kryss av, så ser dere hva som er med i det nye systemet.</p>
            <p className="mt-2 font-sans text-sm" role="status">
              {uncovered.length ? `Alt dere bruker er med, unntatt ${uncovered.map((f) => f.label.toLowerCase()).join(", ")}. Det ser vi på sammen.` : `Alt dere har krysset av for (${used.size} av ${FEATURES.length}), er med i det nye systemet.`}
            </p>
          </div>
          <ul className="flex flex-wrap content-start gap-2" aria-label="Funksjoner i HubSpot">
            {FEATURES.map((f) => {
              const on = used.has(f.id);
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      const next = new Set(used);
                      if (on) next.delete(f.id);
                      else next.add(f.id);
                      setUsed(next);
                    }}
                    className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 font-sans text-[14px] transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"}`}
                  >
                    {on ? <Check size={14} strokeWidth={3} /> : <Minus size={14} />}
                    {f.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
