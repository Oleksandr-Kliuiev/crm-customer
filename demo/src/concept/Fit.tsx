// "What you pay for vs. what you use": the client marks what they use in HubSpot; everything marked is covered,
// and the work HubSpot does not do natively is listed beside it.
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, CalendarDays, Check, ClipboardCheck, Landmark, Minus, Signature, Users } from "lucide-react";
import { useState } from "react";

const FEATURES: { id: string; label: string; covered: boolean }[] = [
  { id: "contacts", label: "Kontakter og selskaper", covered: true },
  { id: "forms", label: "Skjema på nettsiden", covered: true },
  { id: "email", label: "E-postutsendelser", covered: true },
  { id: "lists", label: "Lister og segmenter", covered: true },
  { id: "meetings", label: "Møtebooking", covered: true },
  { id: "reports", label: "Rapporter og oversikter", covered: true },
  { id: "sequences", label: "Salgssekvenser", covered: false },
  { id: "forecast", label: "Salgsprognoser", covered: false },
  { id: "landing", label: "Landingssider og blogg", covered: false },
  { id: "seo", label: "SEO- og annonseverktøy", covered: false },
  { id: "chat", label: "Chatbot og live chat", covered: false },
  { id: "abtest", label: "A/B-testing og lead scoring", covered: false },
];

const MISSING: { icon: React.ReactNode; title: string; body: string }[] = [
  { icon: <ClipboardCheck size={18} />, title: "Søknadsrunder med jury", body: "Kriterier med vekt, habilitet, KI-sammendrag og vektet snitt per søknad." },
  { icon: <Users size={18} />, title: "Eksterne jurymedlemmer", body: "Gjester logger inn med engangskode og ser bare søknadene de er tildelt." },
  { icon: <CalendarDays size={18} />, title: "Arrangementer fra påmelding til evaluering", body: "Plassgrense, venteliste som rykker opp, innsjekk ved døren og spørreskjema etterpå." },
  { icon: <Landmark size={18} />, title: "Brønnøysundregistrene innebygd", body: "Skriv organisasjonsnummer, resten fylles ut og holdes oppdatert hver natt." },
  { icon: <Signature size={18} />, title: "Signering med BankID", body: "Avtaler sendes fra organisasjonskortet; signert PDF arkiveres automatisk." },
];

export function Fit() {
  const [used, setUsed] = useState<Set<string>>(() => new Set(["contacts", "forms", "email", "lists", "meetings"]));
  const total = FEATURES.length;
  const n = used.size;
  const uncovered = FEATURES.filter((f) => used.has(f.id) && !f.covered);

  return (
    <section id="losning" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-20">
        <div className="flex flex-col gap-5">
          <p className="eyebrow">Hvorfor eget CRM</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">Dere betaler for en plattform laget for salgsteam</h2>
          <p className="max-w-[58ch] text-[17px] leading-relaxed text-muted-foreground">
            HubSpot er bygget for markedsføring og salg i stor skala. Dere driver rådgiving, søknadsrunder med jury og arrangementer. Kryss av for det dere faktisk bruker i dag:
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Funksjoner i HubSpot">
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
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[14px] transition-colors ${on ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground"}`}
                  >
                    <AnimatePresence initial={false} mode="popLayout">
                      {on ? (
                        <motion.span key="on" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                          <Check size={14} strokeWidth={3} />
                        </motion.span>
                      ) : (
                        <motion.span key="off" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                          <Minus size={14} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                    {f.label}
                  </motion.button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-wash p-5">
            <p className="text-[17px]">
              Dere bruker <strong className="tnum">{n}</strong> av {total} områder. Resten betaler dere for uten å bruke.
            </p>
            <div className="flex h-3 overflow-hidden rounded-full bg-background" aria-hidden="true">
              <motion.span className="h-full bg-link" animate={{ width: `${(n / total) * 100}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} />
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={uncovered.length ? "gap" : "ok"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-start gap-2 text-sm text-muted-foreground">
                <BadgeCheck size={17} className={`mt-0.5 shrink-0 ${uncovered.length ? "text-warning" : "text-success"}`} />
                {uncovered.length
                  ? `Alt dere bruker er med, unntatt ${uncovered.map((f) => f.label.toLowerCase()).join(", ")}. Det tar vi med i vurderingen før vi bygger.`
                  : "Alt dere har krysset av for, er med i det nye systemet."}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="text-xl font-bold tracking-tight">Det som er kjernen i arbeidet deres</h3>
          <p className="text-[15px] text-muted-foreground">I HubSpot krever dette tilleggsapper, egne integrasjoner eller manuelt arbeid. I eget CRM er det innebygd.</p>
          <motion.ul initial="hide" whileInView="show" viewport={{ once: true, margin: "-80px" }} variants={{ show: { transition: { staggerChildren: 0.08 } } }} className="flex flex-col gap-3">
            {MISSING.map((m) => (
              <motion.li
                key={m.title}
                variants={{ hide: { x: 16 }, show: { x: 0 } }}
                transition={{ type: "spring", stiffness: 260, damping: 26 }}
                className="flex gap-4 rounded-2xl border border-border bg-card p-4 shadow-raised"
              >
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-info-subtle text-info-subtle-foreground">{m.icon}</span>
                <span>
                  <strong className="block text-[16px]">{m.title}</strong>
                  <span className="text-[15px] text-muted-foreground">{m.body}</span>
                </span>
              </motion.li>
            ))}
          </motion.ul>
        </div>
      </div>
    </section>
  );
}
