// Plan: four releases drawn on a time axis, the switch-over without a gap, and the next steps.
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { Button } from "../components/ui";
import { showDemo } from "../lib/store";

const RELEASES: { id: string; date: string; title: string; body: string }[] = [
  { id: "r0", date: "30. okt", title: "Testmiljø", body: "Innlogging med Microsoft, roller og automatisk utrulling." },
  { id: "r1", date: "30. nov", title: "Første versjon i bruk", body: "Register, skjema, arrangementer, e-post og data flyttet fra HubSpot." },
  { id: "r2", date: "18. des", title: "Søknader, jury og KI", body: "Søknadstavle, eksterne jurymedlemmer, KI-sammendrag og utsendelser." },
  { id: "r3", date: "29. jan", title: "Full lansering", body: "Booking og BankID-signering, opplæring og overlevering." },
];

const SWITCH: [string, string][] = [
  ["Prøveimport", "Et utdrag fra HubSpot flyttes i begynnelsen av november, så vi ser datakvaliteten tidlig."],
  ["Parallell drift", "To uker der begge systemene er åpne. Ingen søknader eller påmeldinger går tapt."],
  ["Endelig flytting", "Kontakter, selskaper, aktiviteter og samtykker flyttes og kontrolleres før oppsigelse."],
];

export function Roadmap() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const drawn = reduce || inView;
  return (
    <section id="plan" className="scroll-mt-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 lg:py-20">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="eyebrow">Plan</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">I bruk 30. november, ferdig i januar</h2>
          <p className="text-[17px] leading-relaxed text-muted-foreground">Datoene forutsetter svar på våre spørsmål innen 23. oktober. Hver versjon testes av dere før den tas i bruk.</p>
        </div>

        <div ref={ref} className="relative pt-2">
          <div className="absolute top-[34px] right-0 left-0 hidden h-1 rounded-full bg-secondary md:block" aria-hidden="true">
            <motion.span className="block h-full origin-left rounded-full bg-link" initial={false} animate={{ scaleX: drawn ? 1 : 0.02 }} transition={{ duration: 1.6, ease: [0.2, 0, 0.38, 0.9] }} />
          </div>
          <ol className="grid gap-6 md:grid-cols-4">
            {RELEASES.map((r, i) => (
              <li key={r.id} className="relative flex flex-col gap-2">
                <motion.span
                  className={`relative z-10 inline-flex size-[18px] items-center justify-center rounded-full border-[3px] ${r.id === "r1" ? "border-link bg-link" : "border-link bg-background"}`}
                  style={{ marginTop: 25 }}
                  initial={false}
                  animate={{ scale: drawn ? 1 : 0.6 }}
                  transition={{ type: "spring", stiffness: 420, damping: 16, delay: drawn && !reduce ? 0.25 + i * 0.35 : 0 }}
                  aria-hidden="true"
                />
                <span className="font-mono text-sm text-link">{r.date}</span>
                <strong className="text-[17px] leading-snug">{r.title}</strong>
                <span className="text-[15px] leading-relaxed text-muted-foreground">{r.body}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="mb-4 text-lg font-bold">Overgang fra HubSpot uten brudd</h3>
            <ol className="flex flex-col gap-4">
              {SWITCH.map(([h, b], i) => (
                <li key={h} className="flex gap-4">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-sm font-semibold">{i + 1}</span>
                  <span>
                    <strong className="block text-[16px]">{h}</strong>
                    <span className="text-[15px] text-muted-foreground">{b}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-col justify-between gap-5 rounded-2xl bg-primary p-6 text-primary-foreground">
            <div className="flex flex-col gap-3">
              <p className="font-display text-xs font-semibold tracking-[0.08em] uppercase opacity-70">Neste steg</p>
              <p className="text-[clamp(1.2rem,2vw,1.5rem)] leading-snug font-bold">Beslutning og svar på spørsmålene innen 23. oktober gir første versjon i bruk 30. november.</p>
              <p className="text-[15px] opacity-80">Spørsmålene og sjekklisten for IT ligger i eget dokument.</p>
            </div>
            <Button variant="secondary" size="lg" className="w-fit flex-row-reverse" icon={<ArrowRight size={17} />} onClick={() => showDemo({ page: "today" })}>
              Prøv demoen
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
