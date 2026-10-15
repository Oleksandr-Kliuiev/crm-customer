// The record page (design-system §4.4): header with chips and actions, «Forrige / Neste» through the list it came
// from, Aktivitet with composer, pinned open tasks and upcoming items, a filterable timeline, and key information.
import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Link2, Mail, MapPin, MoreHorizontal, NotebookPen, Signature, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, MenuItem, MenuSeparator, Tooltip } from "../../../components/float";
import { FILTER_OF, type FilterKey, Timeline } from "../../../components/Timeline";
import { Avatar, Badge, Button, Chip, DotLabel, IconButton, Tabs } from "../../../components/ui";
import { TAG_HUES } from "../../../data/catalog";
import { useL } from "../../../i18n/l";
import { fullName } from "../../../lib/actions";
import { dayDiff, fmtDate, fmtDue, fmtKr, fmtOrgnr, fmtTime } from "../../../lib/format";
import { getState, go, openSheet, toast, useStore } from "../../../lib/store";
import { completeTask } from "../../../lib/work";
import { isTyping } from "../../keys";
import { PageHeader } from "../../chrome";
import { PHASE_TONE } from "../orgs/Orgs";
import { Composer, type ComposerHandle } from "./Composer";
import { KeyInfo } from "./KeyInfo";

const STAGE: Record<string, [string, string, number]> = {
  received: ["Mottatt", "Received", 2],
  review: ["Under vurdering", "In review", 3],
  jury: ["Hos juryen", "With the jury", 5],
  recommended: ["Innstilt", "Recommended", 4],
  declined: ["Avslått", "Declined", 1],
};

function Pinned({ orgId }: { orgId: string }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const tasks = useStore((s) => s.db.tasks);
  const meetings = useStore((s) => s.db.meetings);
  const open = tasks.filter((t) => t.orgId === orgId && !t.done);
  const next = meetings.filter((m) => m.orgId === orgId && m.end.getTime() > Date.now());
  if (!open.length && !next.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {open.length > 0 && (
        <div className="rounded-xl border border-border bg-card px-3 py-2.5">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
            {l("Åpne oppgaver", "Open tasks")} · {open.length}
          </p>
          <ul className="flex flex-col gap-1">
            <AnimatePresence initial={false}>
              {open.map((t) => (
                <motion.li key={t.id} layout exit={{ opacity: 0, height: 0 }} className="flex items-center gap-2 text-[13px]">
                  <button type="button" role="checkbox" aria-checked={false} aria-label={t.title} onClick={() => completeTask(t.id)} className="focus-ring inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-input text-transparent hover:border-foreground hover:text-muted-foreground">
                    <Check size={10} strokeWidth={3} />
                  </button>
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className={`shrink-0 text-xs tnum ${dayDiff(t.due) < 0 ? "text-destructive" : "text-muted-foreground"}`}>{fmtDue(t.due, lang)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      )}
      {next.length > 0 && (
        <div className="rounded-xl border border-border bg-card px-3 py-2.5">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">{l("Kommende", "Upcoming")}</p>
          <ul className="flex flex-col gap-1">
            {next.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-[13px]">
                <CalendarCheck size={14} className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{m.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tnum">
                  {dayDiff(m.start) === 0 ? l("i dag", "today") : dayDiff(m.start) === 1 ? l("i morgen", "tomorrow") : fmtDate(m.start, lang)} {fmtTime(m.start, lang)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function OrgCard({ id }: { id: string }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === id));
  const activities = useStore((s) => s.db.activities);
  const apps = useStore((s) => s.db.applications);
  const events = useStore((s) => s.db.events);
  const persons = useStore((s) => s.db.persons);
  const staff = useStore((s) => s.db.staff);
  const listNav = useStore((s) => s.listNav);
  const [tab, setTab] = useState<"activity" | "apps" | "events">("activity");
  const [filters, setFilters] = useState<Set<FilterKey>>(new Set());
  const composer = useRef<ComposerHandle>(null);

  const feed = useMemo(() => activities.filter((a) => a.orgId === id && (!filters.size || filters.has(FILTER_OF[a.type]))), [activities, id, filters]);
  const orgApps = apps.filter((a) => a.orgId === id);
  const people = persons.filter((p) => p.orgId === id);
  const regs = events.flatMap((e) => e.registrations.filter((r) => people.some((p) => p.id === r.personId)).map((r) => ({ e, r })));
  const pos = listNav.indexOf(id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || getState().palette || getState().sheet || getState().view !== "demo") return;
      if (e.key === "n") {
        e.preventDefault();
        setTab("activity");
        requestAnimationFrame(() => composer.current?.focus("note"));
      } else if (e.key === "t") {
        e.preventDefault();
        setTab("activity");
        requestAnimationFrame(() => composer.current?.focus("task"));
      } else if (e.key === "e") {
        e.preventDefault();
        openSheet({ kind: "email", orgId: id, personId: people[0]?.id });
      } else if ((e.key === "j" || e.key === "k") && pos >= 0) {
        const next = listNav[pos + (e.key === "j" ? 1 : -1)];
        if (next) go({ page: "org", id: next });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!org) return <p className="p-8 text-sm text-muted-foreground">{l("Fant ikke organisasjonen. Den kan være slettet.", "We couldn't find the organisation. It may have been deleted.")}</p>;
  const owner = staff.find((s) => s.id === org.ownerId);
  const toggleFilter = (k: FilterKey) => setFilters((f) => (f.has(k) ? new Set([...f].filter((x) => x !== k)) : new Set([...f, k])));
  const FILTERS: [FilterKey, string][] = [
    ["notes", l("Notater", "Notes")],
    ["email", l("E-post", "Email")],
    ["meetings", l("Møter", "Meetings")],
    ["forms", l("Skjema og søknad", "Forms")],
    ["events", l("Arrangement", "Events")],
    ["signing", l("Signering", "Signing")],
    ["system", l("Systemendringer", "System changes")],
  ];

  return (
    <div className="mx-auto max-w-[1240px] pb-6">
      <PageHeader
        crumbs={[{ label: l("Organisasjoner", "Organisations"), to: { page: "orgs" } }, { label: org.name }]}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={org.name} id={org.id} size={36} square />
            {org.name}
          </span>
        }
        actions={
          <>
            {pos >= 0 && (
              <span className="mr-1 flex items-center gap-0.5 text-xs text-muted-foreground tnum">
                <Tooltip label={l("Forrige", "Previous")} kbd="K">
                  <IconButton label={l("Forrige", "Previous")} size="sm" disabled={pos <= 0} onClick={() => go({ page: "org", id: listNav[pos - 1]! })} className="disabled:opacity-40">
                    <ChevronLeft size={16} />
                  </IconButton>
                </Tooltip>
                {pos + 1} {l("av", "of")} {listNav.length}
                <Tooltip label={l("Neste", "Next")} kbd="J">
                  <IconButton label={l("Neste", "Next")} size="sm" disabled={pos >= listNav.length - 1} onClick={() => go({ page: "org", id: listNav[pos + 1]! })} className="disabled:opacity-40">
                    <ChevronRight size={16} />
                  </IconButton>
                </Tooltip>
              </span>
            )}
            <Button size="sm" variant="primary" icon={<NotebookPen size={15} />} kbd="N" onClick={() => (setTab("activity"), requestAnimationFrame(() => composer.current?.focus("note")))}>
              {l("Logg notat", "Log note")}
            </Button>
            <Menu
              label={l("Send e-post", "Send email")}
              placement="bottom-end"
              trigger={(p) => (
                <Button {...p} size="sm" icon={<Mail size={15} />}>
                  {l("Send e-post", "Send email")} <ChevronDown size={13} className="-mr-1 text-muted-foreground" />
                </Button>
              )}
            >
              <MenuItem kbd="E" onSelect={() => openSheet({ kind: "email", orgId: org.id, personId: people[0]?.id })}>
                {l("Send fra mal", "Send from template")}
              </MenuItem>
              <MenuItem onSelect={() => toast({ title: l("Åpner Outlook …", "Opening Outlook …"), body: people.map((p) => p.email).join(", ") })}>{l("Skriv i Outlook", "Write in Outlook")}</MenuItem>
            </Menu>
            <Menu
              label={l("Book møte", "Book a meeting")}
              placement="bottom-end"
              trigger={(p) => (
                <Button {...p} size="sm" icon={<CalendarDays size={15} />}>
                  {l("Book møte", "Book meeting")} <ChevronDown size={13} className="-mr-1 text-muted-foreground" />
                </Button>
              )}
            >
              <MenuItem icon={<Link2 size={15} />} onSelect={() => toast({ title: l("Bookinglenke kopiert", "Booking link copied"), body: "outlook.office.com/bookwithme/kari-nordvik", tone: "success" })}>
                {l("Send bookinglenke", "Send booking link")}
              </MenuItem>
              <MenuItem icon={<CalendarCheck size={15} />} onSelect={() => toast({ title: l("Åpner nytt møte i Outlook …", "Opening a new meeting in Outlook …"), body: org.name })}>
                {l("Opprett møte i Outlook", "Create meeting in Outlook")}
              </MenuItem>
              <MenuItem icon={<NotebookPen size={15} />} onSelect={() => (setTab("activity"), composer.current?.focus("call"))}>
                {l("Logg møte", "Log meeting")}
              </MenuItem>
            </Menu>
            <Button size="sm" icon={<Signature size={15} />} onClick={() => openSheet({ kind: "sign", orgId: org.id })} data-tour="org-sign">
              {l("Send til signering", "Send for signing")}
            </Button>
            <Menu
              label={l("Flere handlinger", "More actions")}
              placement="bottom-end"
              trigger={(p) => (
                <IconButton {...p} label={l("Flere handlinger", "More actions")}>
                  <MoreHorizontal size={17} />
                </IconButton>
              )}
            >
              <MenuItem icon={<Users size={15} />}>{l("Slå sammen med …", "Merge with …")}</MenuItem>
              <MenuItem>{l("Eksporter persondata", "Export personal data")}</MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 size={15} />} danger onSelect={() => toast({ title: l("Flyttet til papirkurven", "Moved to the bin"), body: org.name, undoMs: 10_000 })}>
                {l("Slett", "Delete")}
              </MenuItem>
            </Menu>
          </>
        }
      >
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted-foreground sm:pl-12">
          <span className="tabular-nums slashed-zero">{fmtOrgnr(org.orgnr)}</span>
          <span className="inline-flex items-center gap-1">
            <MapPin size={13} /> {org.kommune}
          </span>
          <DotLabel label={org.phase} tone={PHASE_TONE[org.phase]} className="text-foreground" />
          <span className="flex gap-1">
            {org.tags.map((t) => (
              <Chip key={t} label={t} tone={TAG_HUES[t] ?? 1} />
            ))}
          </span>
          {owner && (
            <span className="inline-flex items-center gap-1.5">
              <Avatar name={owner.name} id={owner.id} size={18} /> {owner.name}
            </span>
          )}
        </div>
      </PageHeader>

      <div className="grid gap-6 px-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-8">
        <div className="flex min-w-0 flex-col gap-4">
          <Tabs
            id="org-tabs"
            value={tab}
            onChange={setTab}
            items={[
              { value: "activity", label: l("Aktivitet", "Activity"), count: activities.filter((a) => a.orgId === id).length },
              { value: "apps", label: l("Søknader", "Applications"), count: orgApps.length },
              { value: "events", label: l("Arrangementer", "Events"), count: regs.length },
            ]}
          />
          {tab === "activity" && (
            <div className="flex flex-col gap-4">
              <Composer ref={composer} orgId={org.id} />
              <Pinned orgId={org.id} />
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={l("Filtrer tidslinjen", "Filter the timeline")}>
                {FILTERS.map(([k, label]) => {
                  const on = filters.has(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleFilter(k)}
                      className={`focus-ring inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                    >
                      {on && <Check size={12} strokeWidth={3} />}
                      {label}
                    </button>
                  );
                })}
              </div>
              <Timeline items={feed} />
            </div>
          )}
          {tab === "apps" && (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
              {orgApps.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => openSheet({ kind: "app", id: a.id })} className="focus-ring-inset flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent/40">
                    <span className="text-xs text-muted-foreground tabular-nums">{a.caseNo}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.title}</span>
                    <span className="text-xs text-muted-foreground tnum">{fmtKr(a.amount, lang)}</span>
                    <DotLabel label={lang === "nb" ? STAGE[a.stage]![0] : STAGE[a.stage]![1]} tone={STAGE[a.stage]![2]} className="w-32 text-[13px]" />
                  </button>
                </li>
              ))}
              {!orgApps.length && <li className="px-4 py-8 text-center text-sm text-muted-foreground">{l("Ingen søknader ennå", "No applications yet")}</li>}
            </ul>
          )}
          {tab === "events" && (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
              {regs.map(({ e, r }) => {
                const p = persons.find((x) => x.id === r.personId);
                return (
                  <li key={`${e.id}-${r.personId}`}>
                    <button type="button" onClick={() => go({ page: "event", id: e.id })} className="focus-ring-inset flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent/40">
                      <CalendarDays size={15} className="text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{e.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {fullName(p)} · {fmtDate(e.start, lang)}
                        </span>
                      </span>
                      <Badge tone={r.status === "attended" ? "success" : r.status === "waitlist" ? "warning" : "neutral"}>
                        {r.status === "attended" ? l("Møtt", "Attended") : r.status === "waitlist" ? l("Venteliste", "Waiting list") : l("Påmeldt", "Registered")}
                      </Badge>
                    </button>
                  </li>
                );
              })}
              {!regs.length && <li className="px-4 py-8 text-center text-sm text-muted-foreground">{l("Ingen påmeldinger", "No registrations")}</li>}
            </ul>
          )}
        </div>
        <aside className="order-first min-w-0 lg:order-none">
          <KeyInfo org={org} />
        </aside>
      </div>
    </div>
  );
}
