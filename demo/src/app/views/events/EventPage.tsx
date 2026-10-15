// One event (design-system §4.6): date, capacity and status in the header; Deltakere, Venteliste, Innsjekk and
// Evaluering as tabs. Cancelling a seat moves the first on the waiting list up and tells them by e-mail.
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Clock, FileDown, Mail, MapPin, MoreHorizontal, Printer, Send, Tag, UserMinus, UserPlus } from "lucide-react";
import { useState } from "react";
import { Menu, MenuItem } from "../../../components/float";
import { Avatar, Badge, Button, IconButton, Meter, Tabs, Ticker } from "../../../components/ui";
import type { EventItem, Registration } from "../../../data/types";
import { useL } from "../../../i18n/l";
import { cancelRegistration, fullName } from "../../../lib/actions";
import { dayDiff, fmtDate, fmtNumber, fmtTime, fmtWhen } from "../../../lib/format";
import { go, patchDb, toast, useStore } from "../../../lib/store";
import { PageHeader } from "../../chrome";
import { CheckIn } from "./CheckIn";
import { DateBlock } from "./Events";

type Tab = "list" | "waiting" | "checkin" | "eval";

export function EventPage({ id }: { id: string }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const ev = useStore((s) => s.db.events.find((e) => e.id === id));
  const route = useStore((s) => s.route);
  const [tab, setTab] = useState<Tab>((route.tab as Tab) ?? (id === "e4" ? "eval" : "list"));
  if (!ev) return null;
  const registered = ev.registrations.filter((r) => r.status === "registered" || r.status === "attended");
  const waiting = ev.registrations.filter((r) => r.status === "waitlist");
  const attended = ev.registrations.filter((r) => r.status === "attended").length;
  const past = dayDiff(ev.end) < 0;
  const evalAt = new Date(ev.end.getTime() + 2 * 3600_000);

  return (
    <div className="mx-auto max-w-[1180px] pb-6">
      <PageHeader
        crumbs={[{ label: l("Arrangementer", "Events"), to: { page: "events" } }, { label: ev.title }]}
        title={
          <span className="flex items-center gap-4">
            <DateBlock date={ev.start} size="lg" />
            <span className="min-w-0">
              <span className="block">{ev.title}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px] font-normal text-muted-foreground">
                <span>{ev.kind}</span>
                <span className="inline-flex items-center gap-1 tnum">
                  <Clock size={13} /> {fmtDate(ev.start, lang)} {fmtTime(ev.start, lang)}–{fmtTime(ev.end, lang)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} /> {ev.place}
                </span>
              </span>
            </span>
          </span>
        }
        actions={
          <>
            <Button size="sm" icon={<Mail size={15} />} onClick={() => go({ page: "email", tab: "compose" })}>
              {l("E-post til deltakerne", "Email participants")}
            </Button>
            {!past && (
              <Button size="sm" variant="primary" icon={<UserPlus size={15} />} onClick={() => toast({ title: l("Legg til deltaker", "Add participant"), body: l("Søk opp personen eller opprett ny på stedet", "Find the person or create a new one on the spot") })}>
                {l("Legg til deltaker", "Add participant")}
              </Button>
            )}
            <Menu
              label={l("Flere handlinger", "More actions")}
              placement="bottom-end"
              trigger={(p) => (
                <IconButton {...p} label={l("Flere handlinger", "More actions")}>
                  <MoreHorizontal size={17} />
                </IconButton>
              )}
            >
              <MenuItem icon={<Printer size={15} />}>{l("Skriv ut deltakerliste", "Print participant list")}</MenuItem>
              <MenuItem icon={<Tag size={15} />}>{l("Navnelapper (PDF)", "Name badges (PDF)")}</MenuItem>
              <MenuItem icon={<FileDown size={15} />}>{l("Eksporter", "Export")}</MenuItem>
            </Menu>
          </>
        }
      >
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{l("Påmeldte", "Registered")}</p>
            <p className="mt-0.5 flex items-baseline gap-1 text-xl font-semibold">
              <Ticker value={registered.length} lang={lang} />
              <span className="text-sm font-normal text-muted-foreground">/ {ev.capacity}</span>
            </p>
            <Meter value={registered.length} max={ev.capacity} className="mt-2" />
          </div>
          <div className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{l("Venteliste", "Waiting list")}</p>
            <p className="mt-0.5 text-xl font-semibold tnum">{waiting.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">{l("Rykker opp automatisk ved avbud", "Moves up automatically on cancellation")}</p>
          </div>
          <div className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{past ? l("Møtte", "Attended") : l("Evaluering", "Evaluation")}</p>
            <p className="mt-0.5 text-xl font-semibold tnum">{past ? attended : <span className="text-base">{fmtWhen(evalAt, lang)}</span>}</p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Send size={11} /> {past ? l(`${ev.evaluation?.responses ?? 0} svar på spørreskjemaet`, `${ev.evaluation?.responses ?? 0} survey answers`) : l("Spørreskjema sendes automatisk til dem som møtte", "Survey goes automatically to those who attended")}
            </p>
          </div>
        </div>
      </PageHeader>

      <div className="px-5 lg:px-8">
        <Tabs
          id="event-tabs"
          value={tab}
          onChange={setTab}
          className="mb-4"
          items={[
            { value: "list", label: l("Deltakere", "Participants"), count: registered.length },
            { value: "waiting", label: l("Venteliste", "Waiting list"), count: waiting.length },
            { value: "checkin", label: l("Innsjekk", "Check-in"), tour: "tab-checkin" },
            { value: "eval", label: l("Evaluering", "Evaluation") },
          ]}
        />
        {tab === "list" && <Participants ev={ev} list={registered} />}
        {tab === "waiting" && <Waiting ev={ev} list={waiting} />}
        {tab === "checkin" && <CheckIn ev={ev} registered={registered} />}
        {tab === "eval" && (ev.evaluation ? <Evaluation ev={ev} /> : <p className="py-10 text-center text-sm text-muted-foreground">{l(`Spørreskjemaet sendes ${fmtWhen(evalAt, lang)} til alle som møtte. Svarene samles her.`, `The survey goes out ${fmtWhen(evalAt, lang)} to everyone who attended. Answers gather here.`)}</p>)}
      </div>
    </div>
  );
}

function Participants({ ev, list }: { ev: EventItem; list: Registration[] }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const persons = useStore((s) => s.db.persons);
  const orgs = useStore((s) => s.db.orgs);
  const flash = useStore((s) => s.flash);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th scope="col" className="h-9 px-4 font-medium">
              {l("Navn", "Name")}
            </th>
            <th scope="col" className="h-9 px-3 font-medium">
              {l("Organisasjon", "Organisation")}
            </th>
            <th scope="col" className="h-9 px-3 font-medium">
              {l("Påmeldt", "Registered")}
            </th>
            <th scope="col" className="h-9 px-3 font-medium">
              Status
            </th>
            <th scope="col" className="w-12" />
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {list.map((r) => {
              const p = persons.find((x) => x.id === r.personId);
              const org = orgs.find((o) => o.id === p?.orgId);
              const fresh = flash[`${ev.id}:${r.personId}`] && Date.now() - flash[`${ev.id}:${r.personId}`]! < 2000;
              return (
                <motion.tr key={r.personId} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={`group [&>td]:h-11 [&>td]:border-t [&>td]:border-border ${fresh ? "flash" : ""}`}>
                  <td className="px-4">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={fullName(p)} id={p?.id} size={26} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{fullName(p)}</span>
                        <span className="block truncate text-xs text-muted-foreground">{p?.title}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-3 text-[13px]">
                    {org ? (
                      <button type="button" onClick={() => go({ page: "org", id: org.id })} className="focus-ring rounded hover:underline">
                        {org.name}
                      </button>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className="px-3 text-[13px] text-muted-foreground tnum">{fmtDate(r.at, lang)}</td>
                  <td className="px-3">{r.status === "attended" ? <Badge tone="success">{l("Møtt", "Attended")}</Badge> : <Badge>{l("Påmeldt", "Registered")}</Badge>}</td>
                  <td className="pr-2">
                    <IconButton label={l(`Meld av ${fullName(p)}`, `Cancel ${fullName(p)}`)} size="sm" onClick={() => cancelRegistration(ev.id, r.personId)} className="opacity-50 group-hover:opacity-100">
                      <UserMinus size={15} />
                    </IconButton>
                  </td>
                </motion.tr>
              );
            })}
          </AnimatePresence>
        </tbody>
      </table>
    </div>
  );
}

function Waiting({ ev, list }: { ev: EventItem; list: Registration[] }) {
  const l = useL();
  const persons = useStore((s) => s.db.persons);
  const orgs = useStore((s) => s.db.orgs);
  const promote = (personId: string) => {
    patchDb((db) => ({ events: db.events.map((e) => (e.id === ev.id ? { ...e, registrations: e.registrations.map((r) => (r.personId === personId ? { ...r, status: "registered" } : r)) } : e)) }));
    const p = persons.find((x) => x.id === personId);
    toast({ title: l(`${fullName(p)} har fått plass`, `${fullName(p)} got a seat`), body: l("Bekreftelse sendes om 10 sekunder", "Confirmation goes out in 10 seconds"), undoMs: 10_000 }, {
      undo: () => patchDb((db) => ({ events: db.events.map((e) => (e.id === ev.id ? { ...e, registrations: e.registrations.map((r) => (r.personId === personId ? { ...r, status: "waitlist" } : r)) } : e)) })),
    });
  };
  if (!list.length) return <p className="py-10 text-center text-sm text-muted-foreground">{l("Ingen på ventelisten", "Nobody on the waiting list")}</p>;
  return (
    <ol className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      <AnimatePresence initial={false}>
        {list.map((r, i) => {
          const p = persons.find((x) => x.id === r.personId);
          const org = orgs.find((o) => o.id === p?.orgId);
          return (
            <motion.li key={r.personId} layout exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 px-4 py-2.5">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-medium tnum">{i + 1}</span>
              <Avatar name={fullName(p)} id={p?.id} size={26} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{fullName(p)}</span>
                <span className="block truncate text-xs text-muted-foreground">{org?.name}</span>
              </span>
              <Button size="xs" variant="outline" icon={<ArrowUp size={13} />} onClick={() => promote(r.personId)}>
                {l("Gi plass", "Give seat")}
              </Button>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}

function Evaluation({ ev }: { ev: EventItem }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const e = ev.evaluation!;
  const max = Math.max(...e.dist);
  const avg = e.dist.reduce((s, n, i) => s + n * (i + 1), 0) / e.responses;
  const [table, setTable] = useState(false);
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="mb-1 flex items-baseline gap-2">
          <h2 className="flex-1 text-[13px] font-semibold">{l("Hvor nyttig var arrangementet?", "How useful was the event?")}</h2>
          <button type="button" onClick={() => setTable((t) => !t)} className="focus-ring rounded text-xs text-link underline underline-offset-2">
            {table ? l("Vis som graf", "Show as chart") : l("Vis som tabell", "Show as table")}
          </button>
        </div>
        <p className="mb-4 text-xs text-muted-foreground">
          {e.responses} {l("svar", "answers")} · {l("snitt", "average")} {fmtNumber(avg, lang, 1)} {l("av", "of")} 5
        </p>
        {table ? (
          <table className="w-full text-[13px]">
            <tbody>
              {e.dist.map((n, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="py-1.5">{i + 1}</td>
                  <td className="py-1.5 text-right tnum">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="flex h-40 items-end gap-3">
            {e.dist.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-xs font-medium tnum">{n}</span>
                <motion.span className="w-full rounded-t-md bg-chart-1" initial={{ height: 0 }} animate={{ height: `${(n / max) * 112}px` }} transition={{ type: "spring", stiffness: 110, damping: 18, delay: i * 0.05 }} />
                <span className="text-xs text-muted-foreground">{i + 1}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <div className="flex flex-col gap-4">
        <section className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">{l("Vil anbefale til andre", "Would recommend")}</p>
          <p className="text-2xl font-semibold tnum">
            <Ticker value={Math.round(e.recommend * 100)} lang={lang} /> %
          </p>
        </section>
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="mb-2 text-[13px] font-semibold">{l("Kommentarer", "Comments")}</h3>
          <ul className="flex flex-col gap-2 text-[13px]">
            {e.comments.map((c) => (
              <li key={c} className="rounded-lg bg-secondary/70 px-3 py-2">
                «{c}»
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
