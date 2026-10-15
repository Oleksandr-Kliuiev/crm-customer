// The jury's own shell (design-system §4.13): «Mine vurderinger» with deadline and progress, the assigned
// applications, the application beside a pinned rubric, autosave, habilitet and «Send inn vurdering».
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, FileText, Languages, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Avatar, Badge, Button, Meter } from "../../../components/ui";
import { CALL_NAME } from "../../../data/seed-programs";
import type { Application } from "../../../data/types";
import { useL } from "../../../i18n/l";
import { setScore, weightedScore } from "../../../lib/actions";
import { addDays, fmtDate, fmtKr, fmtNumber, fmtTime, NOW } from "../../../lib/format";
import { setLang, toast, useStore } from "../../../lib/store";
import { RoleMenu } from "../../DemoDock";

const JUROR = "j1";
const isDone = (a: Application) => !!a.scores[JUROR]?.every((v) => v > 0);
const LEVELS_NB = ["Svak", "Under middels", "Middels", "God", "Svært god"];
const LEVELS_EN = ["Weak", "Below average", "Average", "Good", "Very good"];

export function JuryShell({ embedded = false }: { embedded?: boolean }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const apps = useStore((s) => s.db.applications);
  const orgs = useStore((s) => s.db.orgs);
  const criteria = useStore((s) => s.db.criteria);
  const me = useStore((s) => s.db.staff.find((x) => x.id === JUROR))!;
  const assigned = useMemo(() => apps.filter((a) => a.stage === "jury" && a.conflictJurorId !== JUROR), [apps]);
  // The application on screen stays put when its last criterion is scored; «Neste» moves on.
  const [currentId, setCurrentId] = useState(() => (assigned.find((a) => !isDone(a)) ?? assigned[0])?.id ?? null);
  const [delivered, setDelivered] = useState<Set<string>>(() => new Set(assigned.filter(isDone).map((a) => a.id)));
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [comment, setComment] = useState("");
  const app = assigned.find((a) => a.id === currentId) ?? assigned[0];
  const idx = app ? assigned.indexOf(app) : -1;
  const doneCount = assigned.filter((a) => delivered.has(a.id)).length;
  useEffect(() => setComment(""), [currentId]);
  if (!app) return <p className="p-8 text-sm text-muted-foreground">{l("Ingen tildelte søknader.", "No assigned applications.")}</p>;
  const org = orgs.find((o) => o.id === app.orgId)!;
  const mine = app.scores[JUROR] ?? [0, 0, 0, 0];
  const ready = mine.every((v) => v > 0);
  const avg = weightedScore(app, JUROR);
  const levels = lang === "nb" ? LEVELS_NB : LEVELS_EN;

  const score = (ci: number, n: number) => {
    setScore(app.id, JUROR, ci, n);
    setSavedAt(new Date());
  };
  const deliver = () => {
    setDelivered(new Set([...delivered, app.id]));
    toast({ title: l("Vurderingen er levert", "The review is submitted"), body: l(`Vektet snitt ${avg !== null ? fmtNumber(avg, lang, 1) : "–"} · kan endres til fristen`, `Weighted average ${avg !== null ? fmtNumber(avg, lang, 1) : "–"} · can be changed until the deadline`), tone: "success" });
  };

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 lg:px-6">
        <span className="inline-flex size-7 items-center justify-center rounded-md bg-foreground text-[12px] font-semibold text-background">C</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{l("Mine vurderinger", "My reviews")}</p>
          <p className="truncate text-xs text-muted-foreground">
            {CALL_NAME} · {l("frist", "deadline")} {fmtDate(addDays(NOW, 5), lang)}
          </p>
        </div>
        {!embedded && (
          <span className="lg:hidden">
            <RoleMenu />
          </span>
        )}
        <button type="button" onClick={() => setLang(lang === "nb" ? "en" : "nb")} className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
          <Languages size={15} /> {lang === "nb" ? "English" : "Norsk"}
        </button>
        <span className="flex items-center gap-2 text-[13px]">
          <Avatar name={me.name} id={me.id} size={28} guest />
          <span className="hidden sm:block">
            <span className="block font-medium">{me.name}</span>
            <span className="block text-xs text-muted-foreground">{l("Gjest · engangskode", "Guest · one-time code")}</span>
          </span>
        </span>
      </header>

      <div className={`min-h-0 flex-1 ${embedded ? "grid grid-cols-[264px_minmax(0,1fr)_380px]" : "flex flex-col overflow-y-auto pb-16 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_380px] lg:overflow-hidden lg:pb-0"}`}>
        <nav aria-label={l("Tildelte søknader", "Assigned applications")} className={`${embedded ? "flex" : "hidden lg:flex"} min-h-0 flex-col border-r border-border bg-sidebar`}>
          <div className="px-4 pt-4 pb-3">
            <p className="text-xs text-muted-foreground tnum">
              {doneCount} {l("av", "of")} {assigned.length} {l("levert", "submitted")}
            </p>
            <Meter value={doneCount} max={assigned.length} tone="success" className="mt-1.5" />
          </div>
          <ul className="panel-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
            {assigned.map((a) => {
              const o = orgs.find((x) => x.id === a.orgId);
              const done = delivered.has(a.id);
              const started = !done && (a.scores[JUROR] ?? []).some((v) => v > 0);
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => setCurrentId(a.id)} aria-current={a.id === app.id ? "true" : undefined} className={`focus-ring-inset flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left ${a.id === app.id ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/70"}`}>
                    <span className={`mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border ${done ? "border-success bg-success text-success-foreground" : started ? "border-info" : "border-input"}`}>{done && <Check size={10} strokeWidth={3} />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{o?.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{done ? l("Levert", "Submitted") : started ? l("Påbegynt", "In progress") : l("Ikke startet", "Not started")}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <article className="panel-scroll min-h-0 lg:overflow-y-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={app.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="mx-auto max-w-[640px] px-5 py-6 lg:px-8">
              <p className="text-xs text-muted-foreground tabular-nums">
                {app.caseNo} · {l("mottatt", "received")} {fmtDate(app.submittedAt, lang)}
              </p>
              <h1 className="mt-1 text-xl font-semibold">{app.title}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {org.name} · {org.kommune} · {org.employees} {l("ansatte", "employees")}
              </p>
              <dl className="mt-5 flex flex-col gap-4 text-sm">
                <div>
                  <dt className="mb-1 text-xs font-medium text-muted-foreground">{l("Kort beskrivelse", "Short description")}</dt>
                  <dd className="leading-relaxed">{app.summary}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-xs font-medium text-muted-foreground">{l("Søkt beløp", "Amount requested")}</dt>
                  <dd className="tnum">{fmtKr(app.amount, lang)}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-xs font-medium text-muted-foreground">{l("Marked og kunder", "Market and customers")}</dt>
                  <dd className="leading-relaxed text-foreground/90">{l("Søkeren har intensjonsavtaler med to kunder og et pilotområde i Vestland. Konkurrentene er større, men mangler lokal tilstedeværelse.", "The applicant has letters of intent from two customers and a pilot area in Vestland. Competitors are larger but lack a local presence.")}</dd>
                </div>
              </dl>
              <h2 className="mt-6 mb-2 text-xs font-medium text-muted-foreground">{l("Vedlegg", "Attachments")}</h2>
              <ul className="flex flex-col gap-1.5">
                {["Søknad.pdf", "Prosjektplan.pdf"].map((f) => (
                  <li key={f} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-[13px]">
                    <FileText size={15} className="text-muted-foreground" />
                    <span className="flex-1 font-medium text-link underline underline-offset-2">{f}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <ShieldCheck size={12} /> {l("åpnes i ny fane", "opens in a new tab")}
                    </span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
        </article>

        <aside aria-label={l("Vurdering", "Review")} className="flex min-h-0 flex-col border-border bg-card max-lg:border-t lg:border-l">
          <div className="panel-scroll min-h-0 flex-1 px-5 py-5 lg:overflow-y-auto">
            <div className="flex flex-col gap-5">
              {criteria.map((c, ci) => (
                <fieldset key={c.id}>
                  <legend className="mb-2 flex w-full items-baseline gap-2">
                    <span className="flex-1 text-sm font-medium">{c.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {l("vekt", "weight")} {Math.round(c.weight * 100)} %
                    </span>
                  </legend>
                  <div role="radiogroup" aria-label={c.label} className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => {
                      const on = mine[ci] === n;
                      return (
                        <motion.button
                          key={n}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          aria-label={`${c.label}: ${n} – ${levels[n - 1]}`}
                          data-tour={`score-${ci}-${n}`}
                          whileTap={{ scale: 0.92 }}
                          animate={on ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                          transition={{ duration: 0.22 }}
                          onClick={() => score(ci, n)}
                          className={`focus-ring h-11 rounded-lg border text-[15px] font-semibold tnum transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-accent"}`}
                        >
                          {n}
                        </motion.button>
                      );
                    })}
                  </div>
                  <p className="mt-1 flex justify-between text-xs text-muted-foreground">
                    <span>{levels[0]}</span>
                    <span>{mine[ci] ? levels[mine[ci]! - 1] : ""}</span>
                    <span>{levels[4]}</span>
                  </p>
                </fieldset>
              ))}
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {l("Kommentar til juryen", "Comment to the jury")}
                <textarea rows={3} value={comment} onChange={(e) => (setComment(e.target.value), setSavedAt(new Date()))} placeholder={l("Bare synlig for juryen og rådgiverne", "Only visible to the jury and the advisors")} className="rounded-lg border border-input bg-control-fill px-3 py-2 text-sm font-normal placeholder:text-muted-foreground focus-visible:border-ring" />
              </label>
              <fieldset className="flex flex-col gap-1.5 text-[13px]">
                <legend className="mb-1 text-sm font-medium">{l("Habilitet", "Conflict of interest")}</legend>
                <label className="flex items-center gap-2">
                  <input type="radio" name={`hab-${app.id}`} defaultChecked className="size-4 accent-[var(--primary)]" /> {l("Jeg er ikke inhabil", "I have no conflict of interest")}
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name={`hab-${app.id}`} onChange={() => toast({ title: l("Du fjernes fra søknaden, og rådgiverne varsles", "You are removed from the application and the advisors are notified"), undoMs: 10_000 })} className="size-4 accent-[var(--primary)]" /> {l("Jeg er inhabil", "I have a conflict of interest")}
                </label>
              </fieldset>
            </div>
          </div>
          <div className="sticky bottom-0 flex items-center gap-2 border-t border-border bg-card px-4 py-3">
            <Button size="sm" variant="ghost" icon={<ChevronLeft size={15} />} disabled={idx <= 0} onClick={() => setCurrentId(assigned[idx - 1]!.id)} aria-label={l("Forrige", "Previous")} />
            <span className="min-w-0 flex-1 truncate text-center text-xs text-muted-foreground" role="status">
              {delivered.has(app.id) ? (
                <Badge tone="success">
                  <Check size={11} /> {l("Levert", "Submitted")} · {avg !== null ? fmtNumber(avg, lang, 1) : ""}
                </Badge>
              ) : savedAt ? (
                l(`Utkast lagret ${fmtTime(savedAt, lang)}`, `Draft saved ${fmtTime(savedAt, lang)}`)
              ) : ready ? (
                l(`Vektet snitt ${avg !== null ? fmtNumber(avg, lang, 1) : "–"}`, `Weighted average ${avg !== null ? fmtNumber(avg, lang, 1) : "–"}`)
              ) : (
                l(`${mine.filter((v) => v > 0).length} av 4 vurdert`, `${mine.filter((v) => v > 0).length} of 4 scored`)
              )}
            </span>
            {delivered.has(app.id) ? (
              <Button size="sm" variant="outline" icon={<ChevronRight size={15} />} disabled={idx >= assigned.length - 1} onClick={() => setCurrentId(assigned[idx + 1]!.id)}>
                {l("Neste", "Next")}
              </Button>
            ) : (
              <Button size="sm" variant="primary" disabled={!ready} onClick={deliver} data-tour="jury-deliver">
                {l("Send inn vurdering", "Submit review")}
              </Button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
