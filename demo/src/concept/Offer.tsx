// Plan and delivery: how we work, the four releases on a time axis and the switch-over from HubSpot without a gap.
import { motion, useInView, useReducedMotion } from "motion/react";
import { HandCoins, KeyRound, ShieldCheck, Users } from "lucide-react";
import { type ReactNode, useRef } from "react";

const PROMISES: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <KeyRound size={20} />, title: "Dere eier alt", body: "Kildekode, data og kontoer står i deres navn. Alt kan eksporteres når som helst." },
  { icon: <ShieldCheck size={20} />, title: "Ingen brudd i hverdagen", body: "HubSpot beholdes til første versjon er i bruk og dataene er kontrollert." },
  { icon: <HandCoins size={20} />, title: "Betal per versjon", body: "Hver versjon har avtalt innhold og pris, og dere tester den før den tas i bruk." },
  { icon: <Users size={20} />, title: "Ingen lisens per bruker", body: "Juryen, nye kolleger og gjester koster ingenting ekstra." },
];

const RELEASES: { id: string; date: string; title: string; body: string }[] = [
  { id: "r0", date: "Uke 44", title: "Testmiljø", body: "Innlogging med Microsoft, roller og automatisk utrulling." },
  { id: "r1", date: "Uke 49", title: "Første versjon i bruk", body: "Register, skjema, arrangementer, e-post og data flyttet fra HubSpot." },
  { id: "r2", date: "Uke 51", title: "Søknader, jury og KI", body: "Søknadstavle, eksterne jurymedlemmer, KI-sammendrag og utsendelser. Før jul, eller rett etter nyttår om dere vil." },
  { id: "r3", date: "Uke 4 · 2027", title: "Full lansering", body: "Booking og BankID-signering, opplæring og overlevering." },
];

const SWITCH: [string, string][] = [
  ["Prøveimport", "Et utdrag fra HubSpot flyttes i begynnelsen av november, så vi ser datakvaliteten tidlig."],
  ["Parallell drift", "To uker der begge systemene er åpne. Ingen søknader eller påmeldinger går tapt."],
  ["Endelig flytting", "Kontakter, selskaper, aktiviteter og samtykker flyttes og kontrolleres før HubSpot sies opp."],
];

export function Offer() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const drawn = !!reduce || inView;
  return (
    <section id="plan" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-16 sm:px-6 lg:py-24">
        <div className="flex max-w-3xl flex-col gap-3">
          <h2 className="text-[clamp(1.6rem,3vw,2.2rem)] leading-tight font-semibold tracking-[-0.015em]">Plan og leveranse</h2>
          <p className="max-w-[62ch] text-[16px] leading-relaxed text-muted-foreground">Systemet bygges i fire versjoner. Hver versjon testes av dere før den tas i bruk, og HubSpot beholdes til overgangen er trygg.</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROMISES.map((p, i) => (
            <motion.li
              key={p.title}
              initial={{ y: 12 }}
              whileInView={{ y: 0 }}
              viewport={{ once: true }}
              transition={{ type: "spring", stiffness: 220, damping: 22, delay: i * 0.07 }}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-raised"
            >
              <span className="inline-flex size-10 items-center justify-center rounded-lg bg-secondary text-foreground">{p.icon}</span>
              <strong className="text-[17px] leading-snug font-semibold">{p.title}</strong>
              <span className="text-[15px] leading-relaxed text-muted-foreground">{p.body}</span>
            </motion.li>
          ))}
        </ul>

        <div className="flex flex-col gap-6">
          <h3 className="text-xl font-semibold">I bruk i uke 49, ferdig i januar</h3>
          <div ref={ref} className="relative">
            <div className="absolute top-[34px] right-0 left-0 hidden h-1 rounded-full bg-secondary md:block" aria-hidden="true">
              <motion.span className="block h-full origin-left rounded-full bg-link" initial={false} animate={{ scaleX: drawn ? 1 : 0.02 }} transition={{ duration: 1.6, ease: [0.2, 0, 0.38, 0.9] }} />
            </div>
            <ol className="grid gap-6 md:grid-cols-4">
              {RELEASES.map((r, i) => (
                <li key={r.id} className="relative flex flex-col gap-2">
                  <motion.span
                    className={`relative z-10 inline-flex size-[18px] rounded-full border-[3px] ${r.id === "r1" ? "border-link bg-link" : "border-link bg-background"}`}
                    style={{ marginTop: 25 }}
                    initial={false}
                    animate={{ scale: drawn ? 1 : 0.6 }}
                    transition={{ type: "spring", stiffness: 420, damping: 16, delay: drawn && !reduce ? 0.25 + i * 0.35 : 0 }}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-sm text-link">{r.date}</span>
                  <strong className="text-[17px] leading-snug font-semibold">{r.title}</strong>
                  <span className="text-[15px] leading-relaxed text-muted-foreground">{r.body}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="text-sm text-muted-foreground">Datoene forutsetter svar på spørsmålene våre innen 23. oktober. Hver versjon testes av dere før den tas i bruk.</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 lg:p-6">
          <h3 className="mb-5 text-xl font-semibold">Overgang fra HubSpot uten brudd</h3>
          <ol className="grid gap-6 md:grid-cols-3">
            {SWITCH.map(([h, b], i) => (
              <li key={h} className="flex gap-4">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary font-mono font-semibold">{i + 1}</span>
                <span>
                  <strong className="block text-[17px]">{h}</strong>
                  <span className="text-[15px] leading-relaxed text-muted-foreground">{b}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
