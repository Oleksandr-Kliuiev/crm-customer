// Application peek next to the board: the AI summary with its sources (design-system §6.7), key figures, the jury's
// scores as a heat grid with the weighted average, attachments and the next step for the phase.
import { ChevronDown, FileSpreadsheet, FileText, RotateCcw, ShieldCheck, Signature, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Menu, MenuItem } from "../../../components/float";
import { SidePanel } from "../../../components/overlays";
import { Avatar, Button, DotLabel } from "../../../components/ui";
import { useL } from "../../../i18n/l";
import { fullName, personById, weightedScore } from "../../../lib/actions";
import { type AiSource, streamText } from "../../../lib/ai";
import { dayDiff, fmtDate, fmtKr, fmtNumber } from "../../../lib/format";
import { getState, go, openSheet, toast, useStore } from "../../../lib/store";
import { moveWithUndo, STAGE_TONE, STAGES, useStageLabel } from "./Applications";

const HEAT = ["", "bg-chart-1/10", "bg-chart-1/20", "bg-chart-1/35", "bg-chart-1/55", "bg-chart-1/80 text-primary-foreground"];

export function AppPanel({ id }: { id: string | null }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const app = useStore((s) => s.db.applications.find((a) => a.id === id));
  const org = useStore((s) => s.db.orgs.find((o) => o.id === app?.orgId));
  const criteria = useStore((s) => s.db.criteria);
  const staff = useStore((s) => s.db.staff);
  const label = useStageLabel();
  const [summary, setSummary] = useState("");
  const [source, setSource] = useState<AiSource | null>(null);
  const [busy, setBusy] = useState(false);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => {
    setSummary(app?.summary ?? "");
    setSource(null);
    setBusy(false);
    return () => ctl.current?.abort();
  }, [id]);

  const regenerate = async () => {
    if (!app || !org) return;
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

  const jurors = ["j1", "j2", "s2"].map((j) => staff.find((s) => s.id === j)!);
  const contact = personById(app?.contactId);
  const avg = app ? weightedScore(app) : null;

  return (
    <SidePanel
      open={!!app}
      onClose={() => openSheet(null)}
      label={app ? `${app.caseNo} ${app.title}` : ""}
      width={520}
      header={
        app && (
          <div>
            <div className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="tabular-nums slashed-zero">{app.caseNo}</span>
              <span>·</span>
              <Menu
                label={l("Fase", "Phase")}
                width={210}
                trigger={(p) => (
                  <button {...p} type="button" className="focus-ring inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[13px] text-foreground hover:bg-accent">
                    <DotLabel label={label(app.stage)} tone={STAGE_TONE[app.stage]} />
                    <ChevronDown size={13} className="text-muted-foreground" />
                  </button>
                )}
              >
                {STAGES.map((s) => (
                  <MenuItem key={s} checked={app.stage === s} onSelect={() => moveWithUndo(app, s, label, l)}>
                    <DotLabel label={label(s)} tone={STAGE_TONE[s]} />
                  </MenuItem>
                ))}
              </Menu>
            </div>
            <h2 className="text-base leading-snug font-semibold">{app.title}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
              {org && (
                <button type="button" onClick={() => go({ page: "org", id: org.id })} data-tour="app-org" className="focus-ring inline-flex items-center gap-1.5 rounded font-medium text-foreground hover:underline">
                  <Avatar name={org.name} id={org.id} size={16} square /> {org.name}
                </button>
              )}
              <span>· {fullName(contact)}</span>
              <span>
                · {l("mottatt", "received")} {fmtDate(app.submittedAt, lang)}
              </span>
            </p>
          </div>
        )
      }
      footer={
        app && (
          <>
            <span className="flex-1 text-xs text-muted-foreground">{dayDiff(app.submittedAt) === 0 ? l("Mottatt i dag", "Received today") : l(`${-dayDiff(app.submittedAt)} dager siden innsending`, `${-dayDiff(app.submittedAt)} days since submission`)}</span>
            {app.stage === "received" && (
              <Button size="sm" variant="primary" onClick={() => moveWithUndo(app, "review", label, l)}>
                {l("Start vurdering", "Start review")}
              </Button>
            )}
            {app.stage === "review" && (
              <Button size="sm" variant="primary" onClick={() => moveWithUndo(app, "jury", label, l)}>
                {l("Send til juryen", "Send to the jury")}
              </Button>
            )}
            {app.stage === "jury" && (
              <Button size="sm" onClick={() => toast({ title: l("Påminnelse til juryen sendes", "Reminder to the jury is being sent"), undoMs: 10_000 })}>
                {l("Påminn juryen", "Remind the jury")}
              </Button>
            )}
            {app.stage === "recommended" && org && (
              <Button size="sm" variant="primary" icon={<Signature size={15} />} onClick={() => openSheet({ kind: "sign", orgId: org.id })}>
                {l("Send avtale til signering", "Send agreement for signing")}
              </Button>
            )}
          </>
        )
      }
    >
      {app && (
        <div className="flex flex-col gap-5">
          <section className="rounded-xl border border-info/25 bg-info-subtle/40 p-4">
            <div className="mb-2 flex items-center gap-2">
              <p className="flex flex-1 items-center gap-1.5 text-xs font-medium text-info-subtle-foreground">
                <Sparkles size={13} /> {l("KI-sammendrag · kontroller mot søknaden", "AI summary · check against the application")}
              </p>
              <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} disabled={busy} onClick={regenerate} data-tour="ai-regen">
                {busy ? l("Skriver …", "Writing …") : l("Generer på nytt", "Regenerate")}
              </Button>
            </div>
            <p className="min-h-10 text-sm leading-relaxed">{summary || <span className="ai-sheen">{l("Leser søknaden …", "Reading the application …")}</span>}</p>
            <p className="mt-2.5 text-xs text-muted-foreground">
              {l("Kilder", "Sources")}: {l("søknadsskjema", "application form")}, {l("vedlegg", "attachment")} prosjektplan.pdf · {l("foreslått bransje", "suggested industry")}: <span className="text-foreground">{app.category || "–"}</span>
              {source === "live" && ` · ${l("generert nå", "generated now")}`}
            </p>
          </section>

          <dl className="grid grid-cols-3 gap-2">
            {[
              [l("Søkt beløp", "Requested"), fmtKr(app.amount, lang)],
              [l("Ansatte", "Employees"), org ? fmtNumber(org.employees, lang) : "–"],
              [l("Omsetning 2025", "Revenue 2025"), org?.revenueMnok ? `${fmtNumber(org.revenueMnok, lang, 1)} MNOK` : "–"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border px-3 py-2">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 text-sm font-medium tnum">{v}</dd>
              </div>
            ))}
          </dl>

          <section>
            <div className="mb-2 flex items-baseline gap-2">
              <h3 className="flex-1 text-[13px] font-semibold">{l("Juryens vurdering", "Jury scores")}</h3>
              {avg !== null && (
                <span className="text-xs text-muted-foreground">
                  {l("Vektet snitt", "Weighted average")} <span className="text-base font-semibold text-foreground tnum">{fmtNumber(avg, lang, 1)}</span>
                </span>
              )}
            </div>
            {app.conflictJurorId && (
              <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-warning-subtle px-3 py-2 text-xs text-warning-subtle-foreground">
                <TriangleAlert size={13} /> {l(`${staff.find((s) => s.id === app.conflictJurorId)?.name} har meldt seg inhabil og ser ikke søknaden.`, `${staff.find((s) => s.id === app.conflictJurorId)?.name} declared a conflict of interest and cannot see the application.`)}
              </p>
            )}
            <div className="overflow-hidden rounded-lg border border-border">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-sunken text-xs text-muted-foreground">
                    <th scope="col" className="px-3 py-2 text-left font-medium">
                      {l("Kriterium", "Criterion")}
                    </th>
                    {jurors.map((j) => (
                      <th key={j.id} scope="col" className="w-16 px-1 py-1.5 font-medium">
                        <span className="flex flex-col items-center gap-0.5">
                          <Avatar name={j.name} id={j.id} size={20} guest={j.guest} />
                          {j.name.split(" ")[0]}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {criteria.map((c, ci) => (
                    <tr key={c.id} className="border-t border-border">
                      <td className="px-3 py-1.5">
                        {c.label} <span className="text-xs text-muted-foreground">{Math.round(c.weight * 100)} %</span>
                      </td>
                      {jurors.map((j) => {
                        const v = app.scores[j.id]?.[ci];
                        return (
                          <td key={j.id} className="px-1 py-1 text-center">
                            {app.conflictJurorId === j.id ? (
                              <span className="text-xs text-muted-foreground">{l("inhabil", "conflict")}</span>
                            ) : v ? (
                              <span className={`inline-flex size-7 items-center justify-center rounded-md font-semibold tnum ${HEAT[v]}`}>{v}</span>
                            ) : (
                              <span className="inline-flex size-7 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">·</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{l("Eksterne jurymedlemmer logger inn som gjester med engangskode og ser bare søknadene de er tildelt.", "External jury members sign in as guests with a one-time code and only see the applications assigned to them.")}</p>
          </section>

          <section>
            <h3 className="mb-2 text-[13px] font-semibold">{l("Vedlegg", "Attachments")}</h3>
            <ul className="flex flex-col gap-1.5">
              {[
                [<FileText key="a" size={15} />, "Søknad.pdf", l("12 sider", "12 pages")],
                [<FileText key="b" size={15} />, "Prosjektplan.pdf", l("6 sider", "6 pages")],
                [<FileSpreadsheet key="c" size={15} />, "Budsjett 2027.xlsx", "24 kB"],
              ].map(([icon, name, size]) => (
                <li key={String(name)} className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-[13px]">
                  <span className="text-muted-foreground">{icon}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                  <span className="text-xs text-muted-foreground">{size}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-success-subtle-foreground">
                    <ShieldCheck size={13} /> {l("Virussjekket", "Scanned")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </SidePanel>
  );
}
