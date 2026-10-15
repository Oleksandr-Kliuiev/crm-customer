// "Men hva om …?": the doubts a board raises before leaving a big vendor, answered plainly.
import { AnimatePresence, motion } from "motion/react";
import { Plus } from "lucide-react";
import { useState } from "react";

const QA: [string, string][] = [
  [
    "…utvikleren blir borte?",
    "Koden, dataene og kontoene står i deres navn. Systemet er bygget på vanlig, utbredt teknologi (React og PostgreSQL), det er dokumentert og har faste rutiner for drift, så en annen utvikler kan overta. Vi foreslår i tillegg en navngitt reserveperson fra start.",
  ],
  [
    "…vi trenger noe nytt om et år?",
    "Da bygger vi det, uten nye lisenser eller en dyrere pakke. Små endringer tar dager, ikke måneder, og dere bestemmer rekkefølgen.",
  ],
  [
    "…systemet går ned?",
    "Sikkerhetskopier tas fortløpende, krypteres og lagres hos en annen leverandør i EU, og gjenoppretting øves hvert kvartal. Målet er at alt kjører igjen innen én arbeidsdag.",
  ],
  [
    "…dataene vi har i HubSpot?",
    "Vi flytter kontakter, selskaper, aktiviteter og samtykker, kontrollerer dem sammen med dere og kjører begge systemene parallelt i to uker. HubSpot sies opp først når alt er på plass.",
  ],
  [
    "…sikkerhet og personvern?",
    "Innlogging med Microsoft-kontoen og tofaktor, roller styrt fra Microsoft 365 og data i EU. Samtykker, slettefrister og innsyn er bygget inn, og personopplysninger skrives aldri til logger.",
  ],
  [
    "…det vi gir opp ved å forlate HubSpot?",
    "Avansert markedsføringsautomasjon, annonser, SEO og et stort økosystem av ferdige integrasjoner. Det er laget for salgs- og markedsteam. Det dere bruker i hverdagen, er med.",
  ],
  [
    "…det blir dyrere enn planlagt?",
    "Det er ingen lisens per bruker som vokser med teamet eller juryen. Vi foreslår fast pris per versjon, avtalt før vi starter, og fast pris for vedlikehold.",
  ],
];

export function Objections() {
  const [open, setOpen] = useState(0);
  return (
    <section id="sporsmal" className="scroll-mt-16 border-b border-border bg-wash">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-28">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <p className="eyebrow">Spørsmål vi pleier å få</p>
          <h2 className="text-[clamp(2.4rem,5vw,4rem)] leading-[1] font-bold tracking-[-0.03em]">Men hva om …?</h2>
          <p className="max-w-[40ch] text-[18px] leading-relaxed text-muted-foreground">Å bytte system er en stor beslutning. Her er svarene på det de fleste lurer på.</p>
        </div>
        <ul className="flex flex-col">
          {QA.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <li key={q} className="border-b border-border">
                <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} className="flex w-full items-center gap-4 py-5 text-left">
                  <span className="min-w-0 flex-1 text-[clamp(1.15rem,1.8vw,1.4rem)] font-bold tracking-tight">{q}</span>
                  <motion.span animate={{ rotate: isOpen ? 45 : 0 }} transition={{ type: "spring", stiffness: 400, damping: 24 }} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border">
                    <Plus size={18} />
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="overflow-hidden">
                      <p className="max-w-[62ch] pb-6 text-[17px] leading-relaxed text-muted-foreground">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
