// Six modules, one system — each card opens the matching screen of the live demo.
import { motion } from "motion/react";
import { ArrowUpRight, Building, CalendarDays, CalendarCheck, FileText, Mail, SquareKanban } from "lucide-react";
import type { ReactNode } from "react";
import { type Route, showDemo } from "../lib/store";

const MODULES: { icon: ReactNode; title: string; body: string; route: Route; points: string[] }[] = [
  { icon: <Building size={20} />, title: "Kontakter og organisasjoner", body: "Ett register for selskaper og personer, med fase, bransje og kommune.", route: { page: "orgs" }, points: ["Brønnøysund-oppslag", "Segmenter og eksport", "Dubletter slås sammen"] },
  { icon: <FileText size={20} />, title: "Skjema og innsendinger", body: "Skjema på nettsiden som går rett inn i CRM, med kvittering og saksnummer.", route: { page: "forms" }, points: ["Innebygd i Squarespace", "Samtykker", "Vedlegg med virussjekk"] },
  { icon: <CalendarDays size={20} />, title: "Arrangementer", body: "Fra påmelding til evaluering, uten regneark ved siden av.", route: { page: "event", id: "e1" }, points: ["Venteliste som rykker opp", "Innsjekk på nettbrett", "Evaluering etter 2 timer"] },
  { icon: <SquareKanban size={20} />, title: "Søknader og jury", body: "Søknadsrunder på en tavle, med jury, kriterier og vektet snitt.", route: { page: "apps" }, points: ["Eksterne jurymedlemmer", "Habilitet", "KI-sammendrag"] },
  { icon: <Mail size={20} />, title: "E-post og utsendelser", body: "Maler rådgiverne selv endrer, og utsendelser bare til dem som har samtykket.", route: { page: "email" }, points: ["30 sekunder til å angre", "Ærlig statistikk", "Avmelding og sperrer"] },
  { icon: <CalendarCheck size={20} />, title: "Møter og signering", body: "Booking via Microsoft Bookings og avtaler signert med BankID.", route: { page: "meetings" }, points: ["Ledige tider fra Outlook", "Teams-lenke", "Signert PDF arkiveres"] },
];

const SHARED = ["Tidslinje på hvert kort", "Oppgaver og varsler", "KI foreslår, du bestemmer", "Norsk og engelsk", "Lys og mørk modus", "Universell utforming"];

export function Modules() {
  return (
    <section className="border-b border-border bg-wash">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:px-6 lg:py-20">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="eyebrow">Løsningen</p>
          <h2 className="text-[clamp(1.7rem,3.4vw,2.6rem)] leading-tight font-bold tracking-tight">Seks moduler, ett system</h2>
          <p className="text-[17px] leading-relaxed text-muted-foreground">Hver modul er laget for én del av arbeidet, og alt havner på samme tidslinje. Trykk på et kort for å prøve det i demoen.</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m) => (
            <li key={m.title}>
              <motion.button
                type="button"
                onClick={() => showDemo(m.route)}
                whileHover="hover"
                className="group flex h-full w-full flex-col gap-3 rounded-2xl border border-border bg-card p-5 text-left shadow-raised transition-shadow hover:shadow-overlay"
              >
                <span className="flex items-center gap-3">
                  <motion.span variants={{ hover: { rotate: -8, scale: 1.08 } }} transition={{ type: "spring", stiffness: 400, damping: 14 }} className="inline-flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                    {m.icon}
                  </motion.span>
                  <motion.span variants={{ hover: { x: 3, y: -3 } }} className="ml-auto text-muted-foreground group-hover:text-foreground">
                    <ArrowUpRight size={18} />
                  </motion.span>
                </span>
                <strong className="text-[17px] leading-snug">{m.title}</strong>
                <span className="text-[15px] leading-relaxed text-muted-foreground">{m.body}</span>
                <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                  {m.points.map((p) => (
                    <span key={p} className="rounded-md bg-secondary px-2 py-0.5 text-[13px]">
                      {p}
                    </span>
                  ))}
                </span>
              </motion.button>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] text-muted-foreground">
          <span className="font-semibold text-foreground">Felles for alt:</span>
          {SHARED.map((s, i) => (
            <span key={s} className="flex items-center gap-3">
              {s}
              {i < SHARED.length - 1 && <span className="size-1 rounded-full bg-muted-foreground/50" aria-hidden="true" />}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
