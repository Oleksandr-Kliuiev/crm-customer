// «I dag» (design-system §4.2): a work queue, not analytics. Cards in a fixed order — my tasks, today's meetings,
// submissions to review on the left; waiting on me, upcoming events, jury progress and problems on the right.
import { AnimatePresence, motion } from "motion/react";
import { AlarmClock, CalendarClock, Check, CheckCheck, CornerDownLeft, FileQuestion, ListChecks, MapPin, Plus, Sparkles, Video } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, MenuItem } from "../../../components/float";
import { Avatar, Button, Card, CardHeader, IconButton, Segmented } from "../../../components/ui";
import type { Meeting, Task } from "../../../data/types";
import { weekOf } from "../../../components/Timeline";
import { useL } from "../../../i18n/l";
import { fullName } from "../../../lib/actions";
import { at, dayDiff, fmtDue, fmtTime, fmtWeekday, fmtWhen, NOW } from "../../../lib/format";
import { addTask, go, useStore } from "../../../lib/store";
import { completeTask, logMeeting, myId, resolveSubmission, snoozeTask } from "../../../lib/work";
import { EventsCard, JuryCard, ProblemsCard, WaitingCard } from "./side";

export type Scope = "me" | "team";

function TaskCheck({ done, onClick, label, tour }: { done: boolean; onClick: () => void; label: string; tour?: string }) {
  return (
    <button
      type="button"
      data-tour={tour}
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={onClick}
      className={`focus-ring group/check relative inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border transition-colors duration-150 after:absolute after:-inset-2 ${done ? "border-primary bg-primary text-primary-foreground" : "border-input text-transparent hover:border-foreground hover:text-muted-foreground"}`}
    >
      <motion.span initial={false} animate={done ? { scale: [0.4, 1.15, 1] } : { scale: 1 }} transition={{ duration: 0.3 }}>
        <Check size={11} strokeWidth={3.2} />
      </motion.span>
    </button>
  );
}

function TaskRow({ task, done, onComplete, showOwner, tour }: { task: Task; done: boolean; onComplete: () => void; showOwner: boolean; tour?: string }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === task.orgId));
  const owner = useStore((s) => s.db.staff.find((x) => x.id === task.assigneeId));
  const flashed = useStore((s) => s.flash[task.id]);
  const overdue = !task.done && dayDiff(task.due) < 0;
  return (
    <motion.li layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0, transition: { duration: 0.18 } }} transition={{ type: "spring", stiffness: 420, damping: 40 }} className="overflow-hidden">
      <div className={`flex items-center gap-3 px-4 py-2 transition-colors hover:bg-accent/40 ${flashed && Date.now() - flashed < 2000 ? "flash" : ""}`}>
        <TaskCheck done={done} onClick={onComplete} label={task.title} tour={tour} />
        <div className="min-w-0 flex-1">
          <p className={`line-clamp-2 text-sm transition-colors ${done ? "text-muted-foreground line-through decoration-muted-foreground/50" : ""}`}>{task.title}</p>
          {(org || task.fromAi || showOwner) && (
            <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
              {showOwner && owner && (
                <span className="inline-flex items-center gap-1">
                  <Avatar name={owner.name} id={owner.id} size={14} /> {owner.name.split(" ")[0]}
                </span>
              )}
              {org && (
                <button type="button" onClick={() => go({ page: "org", id: org.id })} className="focus-ring truncate rounded hover:text-foreground hover:underline">
                  {org.name}
                </button>
              )}
              {task.fromAi && (
                <span className="inline-flex items-center gap-1 text-info-subtle-foreground">
                  <Sparkles size={11} /> {l("Fra KI-forslag", "From AI suggestion")}
                </span>
              )}
            </p>
          )}
        </div>
        <span className={`shrink-0 text-xs tnum ${overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}>{fmtDue(task.due, lang)}</span>
        <Menu
          label={l("Utsett", "Snooze")}
          placement="bottom-end"
          width={200}
          trigger={(p) => (
            <IconButton {...p} label={l("Utsett", "Snooze")} size="sm">
              <AlarmClock size={15} />
            </IconButton>
          )}
        >
          <MenuItem onSelect={() => snoozeTask(task.id, "tomorrow")} hint="16:00">
            {l("I morgen", "Tomorrow")}
          </MenuItem>
          <MenuItem onSelect={() => snoozeTask(task.id, "nextWeek")} hint={l("mandag", "Monday")}>
            {l("Neste uke", "Next week")}
          </MenuItem>
        </Menu>
      </div>
    </motion.li>
  );
}

function TasksCard({ scope }: { scope: Scope }) {
  const l = useL();
  const tasks = useStore((s) => s.db.tasks);
  const me = myId();
  const [leaving, setLeaving] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const mine = tasks.filter((t) => (scope === "me" ? t.assigneeId === me : true) && (!t.done || leaving.includes(t.id)));
  const groups: [string, Task[]][] = [
    [l("Forfalt", "Overdue"), mine.filter((t) => dayDiff(t.due) < 0)],
    [l("I dag", "Today"), mine.filter((t) => dayDiff(t.due) === 0)],
    [l("I morgen", "Tomorrow"), mine.filter((t) => dayDiff(t.due) === 1)],
  ];
  const later = mine.filter((t) => dayDiff(t.due) > 1).length;
  const complete = (id: string) => {
    setLeaving((ls) => [...ls, id]);
    completeTask(id);
    window.setTimeout(() => setLeaving((ls) => ls.filter((x) => x !== id)), 900);
  };

  return (
    <Card>
      <CardHeader icon={<ListChecks size={15} />} title={scope === "me" ? l("Mine oppgaver", "My tasks") : l("Teamets oppgaver", "Team tasks")} count={groups.reduce((n, [, g]) => n + g.filter((t) => !t.done).length, 0)}>
        <Button size="xs" variant="ghost" icon={<Plus size={14} />} onClick={() => setAdding(true)}>
          {l("Ny oppgave", "New task")}
        </Button>
      </CardHeader>
      <AnimatePresence initial={false}>
        {adding && (
          <motion.form
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) addTask({ title: draft.trim(), due: at(0, 16) });
              setDraft("");
              setAdding(false);
            }}
          >
            <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg border border-ring bg-background px-3">
              <span className="inline-flex size-[18px] shrink-0 rounded-full border border-dashed border-input" />
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (setAdding(false), setDraft(""))}
                placeholder={l("Hva skal gjøres? Frist i dag kl. 16", "What needs doing? Due today at 16:00")}
                className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                aria-label={l("Ny oppgave", "New task")}
              />
              <CornerDownLeft size={14} className="text-muted-foreground" />
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      <div className="pb-2">
        {groups.map(([label, list]) =>
          list.length ? (
            <section key={label}>
              <h3 className={`px-4 pt-2 pb-1 text-xs font-medium ${label === groups[0]![0] ? "text-destructive" : "text-muted-foreground"}`}>
                {label} <span className="tnum">{list.filter((t) => !t.done).length || ""}</span>
              </h3>
              <ul>
                <AnimatePresence initial={false}>
                  {list.map((t) => (
                    <TaskRow key={t.id} task={t} done={t.done} onComplete={() => complete(t.id)} showOwner={scope === "team"} tour={t.id === mine.find((x) => !x.done)?.id ? "task-0" : undefined} />
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          ) : null,
        )}
        {groups.every(([, g]) => !g.length) && <p className="px-4 py-6 text-center text-sm text-muted-foreground">{l("Ingenting forfaller i dag", "Nothing due today")}</p>}
        {later > 0 && (
          <button type="button" onClick={() => go({ page: "tasks" })} className="focus-ring mx-4 mt-1 rounded text-[13px] text-muted-foreground hover:text-foreground">
            {l(`Vis alle (${later} senere)`, `Show all (${later} later)`)}
          </button>
        )}
      </div>
    </Card>
  );
}

function Prep({ orgId }: { orgId?: string }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const db = useStore((s) => s.db);
  if (!orgId) return <p className="text-xs text-muted-foreground">{l("Internt møte uten tilknyttet organisasjon.", "Internal meeting without an organisation.")}</p>;
  const last = db.activities.find((a) => a.orgId === orgId && a.actorId !== "system");
  const open = db.tasks.filter((t) => t.orgId === orgId && !t.done).length;
  const app = db.applications.find((a) => a.orgId === orgId);
  const stage: Record<string, string> = { received: l("Mottatt", "Received"), review: l("Under vurdering", "In review"), jury: l("Hos juryen", "With the jury"), recommended: l("Innstilt", "Recommended"), declined: l("Avslått", "Declined") };
  const rows: [string, string][] = [
    [l("Siste kontakt", "Last contact"), last ? `${last.title} · ${fmtWhen(last.at, lang)}` : "–"],
    [l("Åpne oppgaver", "Open tasks"), String(open)],
    ...(app ? ([[l("Søknad", "Application"), `${app.caseNo} · ${stage[app.stage]}`]] as [string, string][]) : []),
  ];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="truncate">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function MeetingRow({ m, now, last }: { m: Meeting; now: number; last: boolean }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === m.orgId));
  const persons = useStore((s) => s.db.persons);
  const [prep, setPrep] = useState(false);
  const [logging, setLogging] = useState(false);
  const [note, setNote] = useState("");
  const past = m.end.getTime() < now;
  const live = m.start.getTime() <= now && !past;
  const who = m.personIds.map((id) => fullName(persons.find((p) => p.id === id))).join(", ");
  return (
    <li className="flex gap-3 px-4 py-2.5">
      <div className="w-11 shrink-0 pt-px text-right">
        <p className={`text-[13px] font-medium tnum ${past ? "text-muted-foreground" : ""}`}>{fmtTime(m.start, lang)}</p>
        <p className="text-xs text-muted-foreground tnum">{fmtTime(m.end, lang)}</p>
      </div>
      <div className="relative flex w-3 shrink-0 justify-center pt-1.5" aria-hidden="true">
        {!last && <span className="absolute top-4 -bottom-4 w-px bg-border" />}
        <span className="relative inline-flex size-2.5">
          {live && <span className="live-ping absolute inset-0 rounded-full bg-success" />}
          <span className={`relative size-2.5 rounded-full border-2 ${live ? "border-success bg-success" : past ? "border-border bg-border" : "border-chart-1 bg-background"}`} />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-medium ${past ? "text-muted-foreground" : ""}`}>{m.title}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {org && (
                <button type="button" onClick={() => go({ page: "org", id: org.id })} className="focus-ring rounded hover:text-foreground hover:underline">
                  {org.name}
                </button>
              )}
              {who && <span>{who}</span>}
              <span className="inline-flex items-center gap-1">
                {m.online ? <Video size={12} /> : <MapPin size={12} />} {m.place}
              </span>
            </p>
          </div>
          {live ? (
            <Button size="xs" variant="primary" icon={<Video size={13} />}>
              {l("Bli med", "Join")}
            </Button>
          ) : past ? (
            m.logged ? (
              <span className="inline-flex h-7 items-center gap-1 text-xs text-muted-foreground">
                <CheckCheck size={14} className="text-success" /> {l("Logget", "Logged")}
              </span>
            ) : (
              <Button size="xs" variant="outline" onClick={() => setLogging((v) => !v)} aria-expanded={logging}>
                {l("Logg møtenotat", "Log meeting note")}
              </Button>
            )
          ) : (
            <Button size="xs" variant="ghost" onClick={() => setPrep((v) => !v)} aria-expanded={prep}>
              {l("Forbered", "Prepare")}
            </Button>
          )}
        </div>
        <AnimatePresence initial={false}>
          {prep && !past && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="mt-2 rounded-lg bg-secondary/70 px-3 py-2">
                <Prep orgId={m.orgId} />
              </div>
            </motion.div>
          )}
          {logging && past && !m.logged && (
            <motion.form
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
              onSubmit={(e) => {
                e.preventDefault();
                logMeeting(m.id, note.trim() || l("Møtet er gjennomført.", "The meeting took place."));
                setLogging(false);
              }}
            >
              <textarea
                autoFocus
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") e.currentTarget.form?.requestSubmit();
                }}
                placeholder={l("Hva ble avtalt? ⌘↵ for å lagre", "What was agreed? ⌘↵ to save")}
                className="mt-2 w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-[13px] placeholder:text-muted-foreground focus-visible:border-ring"
              />
              <div className="mt-1.5 flex justify-end gap-1.5">
                <Button size="xs" variant="ghost" onClick={() => setLogging(false)}>
                  {l("Avbryt", "Cancel")}
                </Button>
                <Button size="xs" variant="primary" type="submit">
                  {l("Lagre notat", "Save note")}
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
}

function MeetingsCard({ scope }: { scope: Scope }) {
  const l = useL();
  const meetings = useStore((s) => s.db.meetings);
  const me = myId();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const today = meetings.filter((m) => dayDiff(m.start) === 0 && (scope === "team" || m.ownerId === me)).sort((a, b) => a.start.getTime() - b.start.getTime());
  return (
    <Card>
      <CardHeader icon={<CalendarClock size={15} />} title={l("Dagens møter", "Today's meetings")} count={today.length}>
        <span className="text-xs text-muted-foreground">Outlook · Bookings</span>
      </CardHeader>
      <ol className="pb-1.5">
        {today.map((m, i) => (
          <MeetingRow key={m.id} m={m} now={now} last={i === today.length - 1} />
        ))}
        {!today.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{l("Ingen møter i dag", "No meetings today")}</li>}
      </ol>
    </Card>
  );
}

function SubmissionsCard() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const subs = useStore((s) => s.db.submissions);
  const persons = useStore((s) => s.db.persons);
  const orgs = useStore((s) => s.db.orgs);
  const pending = subs.filter((s) => s.status === "pending");
  return (
    <Card>
      <CardHeader icon={<FileQuestion size={15} />} title={l("Innsendinger til vurdering", "Submissions to review")} count={pending.length}>
        <Button size="xs" variant="ghost" onClick={() => go({ page: "forms" })}>
          {l("Alle innsendinger", "All submissions")}
        </Button>
      </CardHeader>
      <ul className="divide-y divide-border">
        <AnimatePresence initial={false}>
          {pending.map((s) => {
            const p = persons.find((x) => x.id === s.candidateId);
            const org = orgs.find((o) => o.id === p?.orgId);
            return (
              <motion.li key={s.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }} className="overflow-hidden">
                <div className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex items-baseline gap-2">
                    <p className="text-sm font-medium">{s.name}</p>
                    <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{s.email}</p>
                    <span className="shrink-0 text-xs text-muted-foreground">{fmtWhen(s.at, lang)}</span>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-lg bg-secondary/70 px-3 py-2">
                    {p && <Avatar name={fullName(p)} id={p.id} size={24} />}
                    <div className="min-w-0 flex-1 text-[13px]">
                      <p className="truncate">
                        {l("Matcher", "Matches")} <span className="font-medium">{fullName(p)}</span>
                        {org && <span className="text-muted-foreground"> · {org.name}</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.reason} · {s.form}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="xs" variant="primary" onClick={() => resolveSubmission(s.id, "linked")} data-tour={s.id === pending[0]?.id ? "sub-link-0" : undefined}>
                      {l("Koble", "Link")}
                    </Button>
                    <Button size="xs" variant="outline" onClick={() => resolveSubmission(s.id, "created")}>
                      {l("Opprett ny", "Create new")}
                    </Button>
                    <Button size="xs" variant="ghost" onClick={() => resolveSubmission(s.id, "ignored")}>
                      {l("Ignorer", "Ignore")}
                    </Button>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {!pending.length && (
        <p className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-muted-foreground">
          <CheckCheck size={16} className="text-success" /> {l("Alle innsendinger er koblet", "All submissions are linked")}
        </p>
      )}
    </Card>
  );
}

function greeting(lang: "nb" | "en"): string {
  const h = new Date().getHours();
  if (lang === "nb") return h < 10 ? "God morgen" : h < 17 ? "God dag" : "God kveld";
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function Today() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const db = useStore((s) => s.db);
  const [scope, setScope] = useState<Scope>("me");
  const me = myId();
  const first = db.staff.find((s) => s.id === me)!.name.split(" ")[0];
  const summary = useMemo(() => {
    const due = db.tasks.filter((t) => t.assigneeId === me && !t.done && dayDiff(t.due) <= 0).length;
    const meetings = db.meetings.filter((m) => m.ownerId === me && dayDiff(m.start) === 0 && m.end.getTime() > Date.now()).length;
    const subs = db.submissions.filter((s) => s.status === "pending").length;
    const parts = [
      due ? l(`${due} oppgaver forfaller`, `${due} tasks are due`) : l("ingen oppgaver forfaller", "no tasks are due"),
      meetings ? l(`${meetings} møter gjenstår`, `${meetings} meetings to go`) : l("ingen flere møter", "no more meetings"),
      subs ? l(`${subs} innsendinger venter på deg`, `${subs} submissions wait for you`) : "",
    ].filter(Boolean);
    const s = parts.join(", ").replace(/, ([^,]*)$/, l(" og $1", " and $1"));
    return s.charAt(0).toUpperCase() + s.slice(1) + ".";
  }, [db, me, l]);

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-6 pb-8 lg:px-8">
      <header className="mb-5 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground first-letter:uppercase">
            {fmtWeekday(NOW, lang)} · {l("uke", "week")} {weekOf(NOW)}
          </p>
          <h1 className="mt-0.5 text-[22px] font-semibold">
            {greeting(lang)}, {first}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
        </div>
        <div className="ml-auto">
          <Segmented
            label={l("Vis", "Show")}
            value={scope}
            onChange={setScope}
            options={[
              { value: "me", label: l("Meg", "Me") },
              { value: "team", label: l("Team", "Team") },
            ]}
          />
        </div>
      </header>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <TasksCard scope={scope} />
          <MeetingsCard scope={scope} />
          <SubmissionsCard />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <WaitingCard />
          <EventsCard />
          <JuryCard />
          <ProblemsCard />
        </div>
      </div>
    </div>
  );
}
