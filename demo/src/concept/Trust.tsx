// Trust and an honest comparison: what the client gains, what HubSpot does better, and what ownership costs.
import { motion } from "motion/react";
import { Accessibility, Database, KeyRound, Languages, LifeBuoy, Lock, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

const POINTS: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <KeyRound size={19} />, title: "Innlogging med Microsoft-kontoen", body: "Entra ID med tofaktor. Roller tildeles i Entra, eksterne jurymedlemmer kommer inn som gjester." },
  { icon: <Database size={19} />, title: "Data i EU, eid av dere", body: "Server i EU og kryptert sikkerhetskopi hos to EU-leverandører. Gjenoppretting øves hvert kvartal." },
  { icon: <Lock size={19} />, title: "Ingen innlåsing", body: "Kildekode, data og kontoer står i deres navn. Alt kan eksporteres når som helst." },
  { icon: <ShieldCheck size={19} />, title: "Personvern innebygd", body: "Samtykker, slettefrister, innsyn og anonymisering. Personopplysninger skrives aldri til logger." },
  { icon: <Accessibility size={19} />, title: "Universell utforming", body: "Fungerer med tastatur og skjermleser, god kontrast og respekt for redusert bevegelse." },
  { icon: <Languages size={19} />, title: "Norsk og engelsk", body: "Bokmål og engelsk, lys og mørk modus. Datoer og beløp slik nordmenn leser dem." },
];

export function Trust() {
  return (
    <section id="trygghet" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 lg:py-20">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="eyebrow">Trygghet</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">Sikkerhet og personvern fra første dag</h2>
        </div>
        <motion.ul initial="hide" whileInView="show" viewport={{ once: true, margin: "-60px" }} variants={{ show: { transition: { staggerChildren: 0.07 } } }} className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {POINTS.map((p) => (
            <motion.li key={p.title} variants={{ hide: { y: 12 }, show: { y: 0 } }} transition={{ type: "spring", stiffness: 240, damping: 24 }} className="flex flex-col gap-2">
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-border text-link">{p.icon}</span>
              <strong className="text-[17px]">{p.title}</strong>
              <span className="text-[15px] leading-relaxed text-muted-foreground">{p.body}</span>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

const STRONGER = [
  "Et stort økosystem med ferdige integrasjoner.",
  "Avansert markedsføringsautomasjon, annonser og SEO.",
  "Support og opplæring fra leverandøren.",
  "Nye funksjoner kommer uten egen innsats.",
];

const OWNERSHIP: [string, string][] = [
  ["Drift og oppdateringer", "Fast vedlikeholdsavtale, automatiske sikkerhetsoppdateringer og varsler."],
  ["Én server", "Gjenoppretting innen én arbeidsdag fra kopier hos to EU-leverandører."],
  ["Avhengighet av én utvikler", "Dokumentasjon, rutiner og en utpekt reserveperson."],
  ["Nye behov", "Bygges når dere trenger dem, uten nye lisenser."],
];

export function Honest() {
  return (
    <section className="border-b border-border bg-wash">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 lg:py-20">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="eyebrow">Ærlig sammenligning</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">Dette er HubSpot best på, og dette tar dere ansvar for</h2>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="mb-4 text-lg font-bold">Der HubSpot er sterkere</h3>
            <ul className="flex flex-col gap-3 text-[15px]">
              {STRONGER.map((s) => (
                <li key={s} className="flex gap-3">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-chart-3" />
                  {s}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[15px] text-muted-foreground">Det meste av dette er laget for salgs- og markedsteam. Det er ikke der dere bruker tiden.</p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="mb-4 flex items-center gap-2 text-lg font-bold">
              <LifeBuoy size={18} /> Med eget CRM, og slik løser vi det
            </h3>
            <dl className="flex flex-col gap-3 text-[15px]">
              {OWNERSHIP.map(([k, v]) => (
                <div key={k} className="grid gap-0.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                  <dt className="font-semibold">{k}</dt>
                  <dd className="text-muted-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="rounded-2xl border-2 border-foreground bg-card p-6">
          <p className="eyebrow mb-2">Vår anbefaling</p>
          <p className="max-w-[70ch] text-[clamp(1.1rem,1.8vw,1.35rem)] leading-relaxed font-semibold">
            Bygg eget CRM for kjernearbeidet. Behold HubSpot til første versjon er i bruk og dataene er kontrollert, og si opp før neste fornyelse.
          </p>
        </div>
      </div>
    </section>
  );
}
