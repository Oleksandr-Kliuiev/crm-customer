// One event: capacity ring, registrations with the waiting list moving up, a door-side check-in mode and the
// evaluation that goes out two hours after the end.
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ArrowLeft, Check, Clock, MapPin, Send, UserMinus } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Card, Ticker } from "../../components/ui";
import type { EventItem, Registration } from "../../data/types";
import { useT } from "../../i18n/strings";
import { cancelRegistration, fullName, toggleAttendance } from "../../lib/actions";
import { dayDiff, fmtDate, fmtNumber, fmtTime, fmtWhen } from "../../lib/format";
import { go, useStore } from "../../lib/store";

function CapacityRing({ taken, capacity }: { taken: number; capacity: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, taken / capacity);
  return (
    <svg width="112" height="112" viewBox="0 0 112 112" className="shrink-0" role="img" aria-label={`${taken} av ${capacity} plasser`}>
      <circle cx="56" cy="56" r={r} fill="none" stroke="var(--secondary)" strokeWidth="10" />
      <motion.circle
        cx="56"
        cy="56"
        r={r}
        fill="none"
        stroke={p >= 1 ? "var(--warning)" : "var(--chart-1)"}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={c}
        transform="rotate(-90 56 56)"
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - p) }}
        transition={{ type: "spring", stiffness: 70, damping: 16 }}
      />
    </svg>
  );
}

export function EventPage({ id }: { id: string }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const ev = useStore((s) => s.db.events.find((e) => e.id === id));
  const [tab, setTab] = useState<"list" | "checkin" | "eval">(id === "e4" ? "eval" : "list");
  if (!ev) return null;
  const registered = ev.registrations.filter((r) => r.status === "registered" || r.status === "attended");
  const waiting = ev.registrations.filter((r) => r.status === "waitlist");
  const attended = ev.registrations.filter((r) => r.status === "attended").length;
  const past = dayDiff(ev.end) < 0;
  const evalAt = new Date(ev.end.getTime() + 2 * 3600_000);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <button type="button" onClick={() => go({ page: "events" })} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={15} /> {t("events.title")}
      </button>
      <Card className="flex flex-wrap items-center gap-5 p-5">
        <div className="relative">
          <CapacityRing taken={registered.length} capacity={ev.capacity} />
          <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
            <span className="text-2xl font-semibold">
              <Ticker value={registered.length} lang={lang} />
            </span>
            <span className="text-xs text-muted-foreground">av {ev.capacity}</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{ev.kind}</p>
          <h1 className="text-xl font-semibold tracking-tight">{ev.title}</h1>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock size={14} /> {fmtDate(ev.start, lang)} kl. {fmtTime(ev.start, lang)}–{fmtTime(ev.end, lang)}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} /> {ev.place}
            </span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {waiting.length > 0 && <Badge tone="warning">{waiting.length} på venteliste</Badge>}
            {attended > 0 && <Badge tone="success">{attended} møtt</Badge>}
            <Badge tone="info">
              <Send size={11} /> Evaluering sendes {fmtWhen(evalAt, lang)}
            </Badge>
          </div>
        </div>
      </Card>

      <div className="flex gap-1 border-b border-border">
        {(
          [
            ["list", t("events.registered")],
            ["checkin", t("events.checkin")],
            ["eval", t("events.evaluation")],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} data-tour={`tab-${k}`} className={`relative px-3 py-2 text-sm ${tab === k ? "font-medium" : "text-muted-foreground hover:text-foreground"}`}>
            {label}
            {tab === k && <motion.span layoutId="event-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>

      {tab === "list" && <Registrations ev={ev} registered={registered} waiting={waiting} />}
      {tab === "checkin" && <CheckIn ev={ev} registered={registered} />}
      {tab === "eval" && (ev.evaluation ? <Evaluation ev={ev} /> : <p className="text-sm text-muted-foreground">{past ? "Svarene kommer inn nå." : `Spørreskjemaet sendes automatisk ${fmtWhen(evalAt, lang)} til alle som møtte. Svarene samles her som grafer.`}</p>)}
    </div>
  );
}

function Registrations({ ev, registered, waiting }: { ev: EventItem; registered: Registration[]; waiting: Registration[] }) {
  return (
    <LayoutGroup>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-2 text-sm font-semibold">Påmeldte · {registered.length}</h2>
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {registered.slice(0, 14).map((r) => (
                <PersonRow key={r.personId} eventId={ev.id} r={r} action={!["attended"].includes(r.status)} />
              ))}
            </AnimatePresence>
          </ul>
          {registered.length > 14 && <p className="mt-2 text-xs text-muted-foreground">+ {registered.length - 14} til</p>}
        </section>
        <section>
          <h2 className="mb-2 text-sm font-semibold">Venteliste · {waiting.length}</h2>
          <p className="mb-2 text-xs text-muted-foreground">Avmeld en påmeldt: den første på ventelisten rykker opp og får e-post.</p>
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {waiting.map((r) => (
                <PersonRow key={r.personId} eventId={ev.id} r={r} />
              ))}
            </AnimatePresence>
          </ul>
        </section>
      </div>
    </LayoutGroup>
  );
}

function PersonRow({ eventId, r, action = false }: { eventId: string; r: Registration; action?: boolean }) {
  const p = useStore((s) => s.db.persons.find((x) => x.id === r.personId));
  const org = useStore((s) => s.db.orgs.find((o) => o.id === p?.orgId));
  const flashed = useStore((s) => s.flash[`${eventId}:${r.personId}`]);
  return (
    <motion.li
      layout
      layoutId={`reg-${eventId}-${r.personId}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className={`flex items-center gap-3 rounded-lg px-2 py-2 ${flashed && Date.now() - flashed < 2000 ? "flash" : ""}`}
    >
      <Avatar name={fullName(p)} hue={((p?.first.charCodeAt(0) ?? 0) * 37) % 360} size={28} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{fullName(p)}</span>
        <span className="block truncate text-xs text-muted-foreground">{org?.name ?? p?.email}</span>
      </span>
      {action && (
        <button type="button" title="Avmeld" aria-label={`Avmeld ${fullName(p)}`} onClick={() => cancelRegistration(eventId, r.personId)} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground">
          <UserMinus size={15} />
        </button>
      )}
    </motion.li>
  );
}

function CheckIn({ ev, registered }: { ev: EventItem; registered: Registration[] }) {
  const lang = useStore((s) => s.lang);
  const persons = useStore((s) => s.db.persons);
  const [q, setQ] = useState("");
  const attended = registered.filter((r) => r.status === "attended").length;
  const list = registered.filter((r) => {
    const p = persons.find((x) => x.id === r.personId);
    return !q || fullName(p).toLowerCase().includes(q.toLowerCase());
  });
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søk etter navn ved døren …" className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-transparent px-4 text-base" aria-label="Søk etter deltaker" />
        <span className="rounded-xl bg-secondary px-4 py-3 text-sm font-medium tnum">
          <Ticker value={attended} lang={lang} /> av {registered.length} møtt
        </span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {list.slice(0, 16).map((r, idx) => {
          const p = persons.find((x) => x.id === r.personId);
          const on = r.status === "attended";
          return (
            <li key={r.personId}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => toggleAttendance(ev.id, r.personId)}
                data-tour={`checkin-${idx}`}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${on ? "border-success bg-success-subtle" : "border-border hover:bg-accent/60"}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{fullName(p)}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p?.title}</span>
                </span>
                <motion.span
                  className={`inline-flex size-8 items-center justify-center rounded-full ${on ? "bg-success text-white" : "border border-input text-transparent"}`}
                  animate={on ? { scale: [0.6, 1.15, 1] } : { scale: 1 }}
                  transition={{ duration: 0.35 }}
                >
                  <Check size={17} strokeWidth={3} />
                </motion.span>
              </motion.button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Store trykkflater for nettbrett ved inngangen. «Møtt» kan angres med et nytt trykk.</p>
    </section>
  );
}

function Evaluation({ ev }: { ev: EventItem }) {
  const lang = useStore((s) => s.lang);
  const e = ev.evaluation!;
  const max = Math.max(...e.dist);
  const avg = e.dist.reduce((s, n, i) => s + n * (i + 1), 0) / e.responses;
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Card className="p-5">
        <h2 className="mb-1 font-semibold">Hvor nyttig var arrangementet?</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          {e.responses} svar · snitt {fmtNumber(avg, lang, 1)} av 5
        </p>
        <div className="flex h-40 items-end gap-3">
          {e.dist.map((n, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-xs font-medium tnum">{n}</span>
              <motion.span className="w-full rounded-t-md bg-chart-1" initial={{ height: 0 }} animate={{ height: `${(n / max) * 120}px` }} transition={{ type: "spring", stiffness: 90, damping: 16, delay: i * 0.07 }} />
              <span className="text-xs text-muted-foreground">{i + 1}</span>
            </div>
          ))}
        </div>
      </Card>
      <div className="flex flex-col gap-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Vil anbefale til andre</p>
          <p className="text-3xl font-semibold tnum">
            <Ticker value={Math.round(e.recommend * 100)} lang={lang} /> %
          </p>
        </Card>
        <Card className="p-5">
          <h3 className="mb-2 text-sm font-semibold">Kommentarer</h3>
          <ul className="flex flex-col gap-2 text-sm">
            {e.comments.map((c) => (
              <li key={c} className="rounded-lg bg-secondary/60 px-3 py-2">
                «{c}»
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Button className="w-fit" variant="outline" onClick={() => go({ page: "email" })}>
        Inviter deltakerne til neste arrangement
      </Button>
    </div>
  );
}
