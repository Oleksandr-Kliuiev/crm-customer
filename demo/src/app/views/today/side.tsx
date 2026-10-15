// Right column of «I dag»: what waits on me, the next fortnight of events, jury progress and the problems the system
// could not solve alone (design-system §4.2, cards 4–7). Each card shows at most five items.
import { AlertTriangle, BellRing, CalendarDays, Check, FileClock, Gavel, Hourglass, RefreshCw, Signature } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip } from "../../../components/float";
import { Avatar, Badge, Button, Card, CardHeader, IconButton, Meter } from "../../../components/ui";
import { useL } from "../../../i18n/l";
import { CALL_NAME } from "../../../data/seed-programs";
import { addDays, dayDiff, fmtDate, fmtTime, NOW } from "../../../lib/format";
import { go, openSheet, toast, useStore } from "../../../lib/store";
import { remindJuror, resolveProblem } from "../../../lib/work";

function Row({ icon, title, sub, action, onOpen }: { icon: ReactNode; title: ReactNode; sub: ReactNode; action?: ReactNode; onOpen?: () => void }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40">
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">{icon}</span>
      <button type="button" onClick={onOpen} disabled={!onOpen} className="focus-ring min-w-0 flex-1 rounded text-left disabled:cursor-default">
        <p className="truncate text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{sub}</p>
      </button>
      {action}
    </li>
  );
}

export function WaitingCard() {
  const l = useL();
  const apps = useStore((s) => s.db.applications);
  const orgs = useStore((s) => s.db.orgs);
  const problems = useStore((s) => s.db.problems);
  const slow = apps.filter((a) => a.stage === "review" && dayDiff(a.submittedAt) <= -7).sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
  const sign = problems.filter((p) => p.kind === "signature" && !p.resolved);
  const count = slow.length + sign.length;
  return (
    <Card>
      <CardHeader icon={<Hourglass size={15} />} title={l("Venter på meg", "Waiting on me")} count={count} />
      <ul className="pb-1.5">
        {slow.slice(0, 3).map((a) => (
          <Row
            key={a.id}
            icon={<FileClock size={15} />}
            title={`${a.caseNo} · ${a.title}`}
            sub={l(`${orgs.find((o) => o.id === a.orgId)?.name} · under vurdering i ${-dayDiff(a.submittedAt)} dager`, `${orgs.find((o) => o.id === a.orgId)?.name} · in review for ${-dayDiff(a.submittedAt)} days`)}
            onOpen={() => openSheet({ kind: "app", id: a.id })}
          />
        ))}
        {sign.map((p) => (
          <Row
            key={p.id}
            icon={<Signature size={15} />}
            title={p.detail.split(" · ")[0]}
            sub={l("Samarbeidsavtale uten svar i 9 dager · 1 av 2 har signert", "Agreement without reply for 9 days · 1 of 2 signed")}
            onOpen={() => p.orgId && go({ page: "org", id: p.orgId })}
            action={
              <Button size="xs" variant="outline" onClick={() => (toast({ title: l("Påminnelse sendes", "Reminder is being sent"), body: p.detail.split(" · ")[0], undoMs: 10_000 }, { commit: () => resolveProblem(p.id, l("Påminnelse sendt via signeringstjenesten", "Reminder sent via the signing service")) }))}>
                {l("Påminn", "Remind")}
              </Button>
            }
          />
        ))}
        {!count && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{l("Ingenting venter på deg", "Nothing is waiting on you")}</li>}
      </ul>
    </Card>
  );
}

export function EventsCard() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const events = useStore((s) => s.db.events);
  const soon = events.filter((e) => dayDiff(e.start) >= 0 && dayDiff(e.start) <= 14).sort((a, b) => a.start.getTime() - b.start.getTime());
  return (
    <Card>
      <CardHeader icon={<CalendarDays size={15} />} title={l("Kommende arrangementer", "Upcoming events")} count={soon.length}>
        <span className="text-xs text-muted-foreground">{l("14 dager", "14 days")}</span>
      </CardHeader>
      <ul className="pb-1.5">
        {soon.map((e) => {
          const taken = e.registrations.filter((r) => r.status === "registered" || r.status === "attended").length;
          const waiting = e.registrations.filter((r) => r.status === "waitlist").length;
          const month = new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { month: "short" }).format(e.start).replace(".", "");
          return (
            <li key={e.id}>
              <button type="button" onClick={() => go({ page: "event", id: e.id })} className="focus-ring-inset flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/40">
                <span className="flex w-10 shrink-0 flex-col items-center rounded-md border border-border py-0.5 leading-tight">
                  <span className="text-[10.5px] font-medium text-muted-foreground uppercase">{month}</span>
                  <span className="text-[15px] font-semibold tnum">{e.start.getDate()}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{e.title}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <Meter value={taken} max={e.capacity} className="w-24" label={`${taken} / ${e.capacity}`} />
                    <span className="text-xs text-muted-foreground tnum">
                      {taken}/{e.capacity}
                    </span>
                    {waiting > 0 && (
                      <Badge tone="warning" className="h-[18px]">
                        {waiting} {l("venter", "waiting")}
                      </Badge>
                    )}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{dayDiff(e.start) === 1 ? `${l("i morgen", "tomorrow")} ${fmtTime(e.start, lang)}` : fmtDate(e.start, lang)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function JuryCard() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const apps = useStore((s) => s.db.applications);
  const staff = useStore((s) => s.db.staff);
  const jurors = ["j1", "j2", "s2"].map((id) => {
    const p = staff.find((s) => s.id === id)!;
    const assigned = apps.filter((a) => a.stage === "jury" && a.conflictJurorId !== id);
    const done = assigned.filter((a) => a.scores[id]?.every((v) => v > 0)).length;
    return { p, total: assigned.length, done };
  });
  return (
    <Card>
      <CardHeader icon={<Gavel size={15} />} title={l("Jury-fremdrift", "Jury progress")}>
        <span className="truncate text-xs text-muted-foreground">
          {CALL_NAME} · {l("frist", "due")} {fmtDate(addDays(NOW, 5), lang)}
        </span>
      </CardHeader>
      <ul className="pb-1.5">
        {jurors.map(({ p, total, done }) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-2">
            <Avatar name={p.name} id={p.id} size={26} guest={p.guest} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm">
                <span className="truncate font-medium">{p.name}</span>
                {p.guest && <span className="text-xs text-muted-foreground">{l("gjest", "guest")}</span>}
              </p>
              <span className="mt-1 flex items-center gap-2">
                <Meter value={done} max={total} tone={done === total ? "success" : "accent"} className="w-28" label={`${done} / ${total}`} />
                <span className="text-xs text-muted-foreground tnum">
                  {done} {l("av", "of")} {total}
                </span>
              </span>
            </div>
            {done < total ? (
              <Tooltip label={l("Send påminnelse", "Send reminder")}>
                <IconButton label={l("Send påminnelse", "Send reminder")} size="sm" onClick={() => remindJuror(p.id, total - done)}>
                  <BellRing size={15} />
                </IconButton>
              </Tooltip>
            ) : (
              <span className="inline-flex size-7 items-center justify-center text-success" aria-label={l("Ferdig", "Done")}>
                <Check size={16} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ProblemsCard() {
  const l = useL();
  const problems = useStore((s) => s.db.problems);
  const open = problems.filter((p) => p.kind !== "signature" && !p.resolved);
  if (!open.length) return null;
  return (
    <Card>
      <CardHeader icon={<AlertTriangle size={15} />} title={l("Problemer", "Problems")} count={open.length} />
      <ul className="pb-1.5">
        {open.map((p) => (
          <Row
            key={p.id}
            icon={p.kind === "bounce" ? <AlertTriangle size={15} className="text-warning-subtle-foreground" /> : <RefreshCw size={15} />}
            title={p.title}
            sub={p.detail}
            onOpen={p.orgId ? () => go({ page: "org", id: p.orgId! }) : undefined}
            action={
              p.kind === "bounce" ? (
                <Button size="xs" variant="outline" onClick={() => resolveProblem(p.id, l("2 adresser er sperret for utsendelser", "2 addresses are blocked from campaigns"))}>
                  {l("Sperr adressene", "Block addresses")}
                </Button>
              ) : (
                <Button size="xs" variant="outline" onClick={() => (resolveProblem(p.id, l("Endringen er kontrollert", "The change is checked")), p.orgId && go({ page: "org", id: p.orgId }))}>
                  {l("Kontroller", "Review")}
                </Button>
              )
            }
          />
        ))}
      </ul>
    </Card>
  );
}
