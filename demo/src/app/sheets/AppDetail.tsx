// Application detail: AI summary to check against the application, key figures and the jury's weighted scores.
import { motion } from "motion/react";
import { RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "../../components/overlays";
import { Avatar, Badge, Button } from "../../components/ui";
import type { Stage } from "../../data/types";
import { fullName, moveApplication, personById, weightedScore } from "../../lib/actions";
import { streamText, type AiSource } from "../../lib/ai";
import { fmtDate, fmtKr, fmtNumber } from "../../lib/format";
import { getState, openSheet, useStore } from "../../lib/store";

const STAGES: { id: Stage; label: string }[] = [
  { id: "received", label: "Mottatt" },
  { id: "review", label: "Under vurdering" },
  { id: "jury", label: "Hos juryen" },
  { id: "recommended", label: "Innstilt" },
  { id: "declined", label: "Avslått" },
];

export function AppDetailSheet({ open, id }: { open: boolean; id?: string }) {
  const lang = useStore((s) => s.lang);
  const app = useStore((s) => s.db.applications.find((a) => a.id === id));
  const org = useStore((s) => s.db.orgs.find((o) => o.id === app?.orgId));
  const criteria = useStore((s) => s.db.criteria);
  const staff = useStore((s) => s.db.staff);
  const [summary, setSummary] = useState("");
  const [source, setSource] = useState<AiSource | null>(null);
  const [busy, setBusy] = useState(false);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => {
    setSummary(app?.summary ?? "");
    setSource(null);
    return () => ctl.current?.abort();
  }, [id]);

  if (!app || !org) return <Sheet open={open} onClose={() => openSheet(null)} title="Søknad">{null}</Sheet>;
  const contact = personById(app.contactId);
  const avg = weightedScore(app);
  const jurors = ["j1", "j2", "s2"].map((j) => staff.find((s) => s.id === j)!);

  const regenerate = async () => {
    ctl.current?.abort();
    ctl.current = new AbortController();
    setBusy(true);
    setSummary("");
    const prompt =
      `Oppsummer denne søknaden til et næringsprogram i to korte setninger på norsk bokmål for en rådgiver. Ikke vurder eller anbefal. ` +
      `Søker: ${org.name} (${org.employees} ansatte, ${org.nace.label}, ${org.kommune}). Prosjekt: ${app.title}. Søkt beløp: ${app.amount} kr. Beskrivelse: ${app.summary}`;
    const src = await streamText(prompt, app.summary, setSummary, ctl.current.signal, !getState().tour);
    setSource(src);
    setBusy(false);
  };

  return (
    <Sheet
      open={open}
      onClose={() => openSheet(null)}
      width={600}
      title={
        <span>
          <span className="mr-2 font-mono text-sm text-muted-foreground">{app.caseNo}</span>
          {app.title}
        </span>
      }
      subtitle={`${org.name} · mottatt ${fmtDate(app.submittedAt, lang)} · ${fullName(contact)}`}
    >
      <div className="flex flex-col gap-5">
        <section className="rounded-xl border border-info/30 bg-info-subtle/50 p-4">
          <div className="mb-1.5 flex items-center gap-2">
            <p className="flex flex-1 items-center gap-1.5 text-xs font-semibold text-info-subtle-foreground">
              <Sparkles size={13} /> KI-sammendrag · kontroller mot søknaden
            </p>
            <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} disabled={busy} onClick={regenerate} data-tour="ai-regen">
              {busy ? "Skriver …" : "Lag på nytt"}
            </Button>
          </div>
          <p className="min-h-10 text-sm leading-relaxed">
            {summary || <span className="text-muted-foreground">Leser søknaden …</span>}
            {busy && <motion.span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-foreground" animate={{ opacity: [1, 0] }} transition={{ duration: 0.7, repeat: Infinity }} />}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Foreslått bransje: <span className="font-medium text-foreground">{app.category || "–"}</span>
            {source === "live" && " · generert nå"}
          </p>
        </section>

        <dl className="grid grid-cols-3 gap-3">
          {[
            ["Søkt beløp", fmtKr(app.amount, lang)],
            ["Ansatte", fmtNumber(org.employees, lang)],
            ["Omsetning 2025", org.revenueMnok ? `${fmtNumber(org.revenueMnok, lang, 1)} MNOK` : "–"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-border p-3">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 font-semibold tnum">{v}</dd>
            </div>
          ))}
        </dl>

        <section>
          <div className="mb-2 flex items-center gap-2">
            <h3 className="flex-1 text-sm font-semibold">Juryens vurdering</h3>
            {avg !== null && <Badge tone="info">Vektet snitt {fmtNumber(avg, lang, 1)}</Badge>}
          </div>
          {app.conflictJurorId && (
            <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-warning-subtle px-3 py-2 text-xs text-warning-subtle-foreground">
              <TriangleAlert size={13} /> {staff.find((s) => s.id === app.conflictJurorId)?.name} har meldt seg inhabil og ser ikke søknaden.
            </p>
          )}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Kriterium</th>
                  {jurors.map((j) => (
                    <th key={j.id} className="px-2 py-2 text-center font-medium">
                      <span className="inline-flex flex-col items-center gap-1">
                        <Avatar name={j.name} hue={j.hue} size={22} guest={j.guest} />
                        {j.name.split(" ")[0]}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {criteria.map((c, ci) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="px-3 py-2">
                      {c.label} <span className="text-xs text-muted-foreground">· {Math.round(c.weight * 100)} %</span>
                    </td>
                    {jurors.map((j) => {
                      const v = app.scores[j.id]?.[ci];
                      const conflict = app.conflictJurorId === j.id;
                      return (
                        <td key={j.id} className="px-2 py-2 text-center tnum">
                          {conflict ? <span className="text-xs text-muted-foreground">inhabil</span> : v ? <span className="inline-flex size-7 items-center justify-center rounded-md bg-secondary font-semibold">{v}</span> : <span className="text-muted-foreground">·</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Eksterne jurymedlemmer logger inn som gjester med engangskode og ser bare søknadene de er tildelt.</p>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold">Fase</h3>
          <div className="flex flex-wrap gap-1.5">
            {STAGES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => moveApplication(app.id, s.id)}
                className={`relative isolate h-8 rounded-full border px-3 text-[13px] ${app.stage === s.id ? "border-primary text-primary-foreground" : "border-border hover:bg-accent"}`}
              >
                {app.stage === s.id && <motion.span layoutId={`stage-${app.id}`} className="absolute inset-0 -z-10 rounded-full bg-primary" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                {s.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
