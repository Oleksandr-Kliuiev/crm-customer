// Closing of the proposal: what happens next, in order, with no pressure; the demo stays one click away.
import { ArrowRight } from "lucide-react";
import { showDemo } from "../lib/store";

const STEPS: [string, string][] = [
  ["Svar på de åpne spørsmålene", "Vi har sendt en kort liste: hvor dataene skal flyttes fra, BankID-leverandør, e-postkonto og noen valg om personvern. For å holde planen trenger vi svarene innen 23. oktober."],
  ["En kontaktperson hos IT", "Innlogging med Microsoft og e-post fra eget domene krever noen få innstillinger hos dere. Vi sender en sjekkliste."],
  ["Testmiljø og første versjon", "Dere får et testmiljø i uke 44 og tar første versjon i bruk i uke 49. HubSpot beholdes til dere er trygge på overgangen."],
];

export function NextSteps() {
  return (
    <section id="neste-steg" className="scroll-mt-16 border-b border-border bg-wash">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-24">
        <div className="flex flex-col gap-4">
          <h2 className="text-[clamp(1.6rem,3vw,2.2rem)] leading-tight font-semibold tracking-[-0.015em]">Neste steg</h2>
          <p className="max-w-[44ch] text-[16px] leading-relaxed text-muted-foreground">Prøv gjerne demoen sammen med kollegene først. Alt i den kan klikkes på, og ingenting sendes ut.</p>
          <button type="button" onClick={() => showDemo({ page: "today" })} className="focus-ring inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-primary px-5 font-sans text-[15px] font-medium text-primary-foreground hover:bg-primary/90">
            Åpne demoen <ArrowRight size={16} />
          </button>
        </div>
        <ol className="flex flex-col gap-5">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex gap-4">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card font-sans text-sm font-medium tnum">{i + 1}</span>
              <span>
                <span className="block text-[17px] font-semibold">{title}</span>
                <span className="mt-1 block text-[15px] leading-relaxed text-muted-foreground">{body}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
