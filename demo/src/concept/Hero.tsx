// Hero: the thesis in one sentence, and the product proving it — a web application becoming a finished case.
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { SubmissionFlow } from "../components/SubmissionFlow";
import { Button } from "../components/ui";
import { showConcept, showDemo } from "../lib/store";

const FACTS: [string, string][] = [
  ["12 av 12", "ønsker fra prosjektplanen er med"],
  ["30. november", "første versjon tas i bruk"],
  ["0 kr", "i lisens per bruker"],
  ["EU", "dataene lagres i EU og eies av dere"],
];

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(60%_60%_at_70%_20%,var(--wash-strong),transparent_70%)]" />
      <div className="relative mx-auto flex max-w-6xl flex-col gap-10 px-4 pt-14 pb-16 sm:px-6 lg:pt-20">
        <div className="flex max-w-3xl flex-col gap-5">
          <p className="eyebrow">Konsept og demo · oktober 2026</p>
          <h1 className="text-[clamp(2.1rem,5.2vw,3.9rem)] leading-[1.04] font-bold tracking-[-0.025em]">Rådgiving, søknader og arrangementer i ett system dere eier</h1>
          <p className="max-w-[60ch] text-[clamp(1.05rem,1.6vw,1.2rem)] leading-relaxed text-muted-foreground">
            Et CRM bygget for åtte rådgivere og søknadsrunder med jury, ikke for et salgsteam på hundre. Innlogging med Microsoft-kontoen dere allerede har, data i EU og ingen lisens per bruker.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="primary" size="lg" icon={<ArrowRight size={17} />} className="flex-row-reverse" onClick={() => showDemo({ page: "today" })}>
              Åpne demoen
            </Button>
            <Button size="lg" onClick={() => showConcept("okonomi")}>
              Regn på besparelsen
            </Button>
          </div>
        </div>

        <motion.figure initial={{ opacity: 1 }} className="flex flex-col gap-3 rounded-2xl border border-border bg-wash p-3 font-sans shadow-raised sm:p-5">
          <SubmissionFlow
            loop
            applicant={{
              orgnr: "927481306",
              orgName: "Fjordglans Akvakultur AS",
              person: "Kristin Seim",
              email: "kristin@fjordglansakvakultur.no",
              project: "Sporbar laks fra merd til butikk",
              caseNo: "S-2026-0119",
              site: "deresnettside.no/sok",
            }}
          />
          <figcaption className="px-1 font-display text-sm text-muted-foreground">
            En søknad fra nettsiden blir organisasjon fra Brønnøysundregistrene, kontakt uten dubletter, kvittering med saksnummer og kort på søknadstavlen. Ingen taster noe.
          </figcaption>
        </motion.figure>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
          {FACTS.map(([value, label]) => (
            <div key={label} className="flex flex-col gap-1 border-l-2 border-link pl-4">
              <dt className="order-2 text-sm text-muted-foreground">{label}</dt>
              <dd className="order-1 text-2xl font-bold tracking-tight">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
