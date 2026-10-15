// Events: the coming ones first with capacity and waiting list at a glance; past ones with their evaluation.
import { ChevronRight, MapPin } from "lucide-react";
import { useState } from "react";
import { Badge, Meter, Segmented } from "../../../components/ui";
import { useL } from "../../../i18n/l";
import { dayDiff, fmtTime } from "../../../lib/format";
import { go, useStore } from "../../../lib/store";
import { PageHeader } from "../../chrome";

export function DateBlock({ date, size = "md" }: { date: Date; size?: "md" | "lg" }) {
  const lang = useStore((s) => s.lang);
  const month = new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { month: "short" }).format(date).replace(".", "");
  const weekday = new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { weekday: "short" }).format(date).replace(".", "");
  return (
    <span className={`flex shrink-0 flex-col items-center overflow-hidden rounded-lg border border-border bg-card leading-tight ${size === "lg" ? "w-16" : "w-12"}`}>
      <span className={`w-full bg-secondary text-center font-medium text-muted-foreground uppercase ${size === "lg" ? "py-0.5 text-[11px]" : "text-[10px]"}`}>{month}</span>
      <span className={`font-semibold tnum ${size === "lg" ? "pt-1 text-2xl" : "pt-0.5 text-lg"}`}>{date.getDate()}</span>
      <span className={`text-muted-foreground ${size === "lg" ? "pb-1.5 text-xs" : "pb-1 text-[10.5px]"}`}>{weekday}</span>
    </span>
  );
}

export function Events() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const events = useStore((s) => s.db.events);
  const [when, setWhen] = useState<"upcoming" | "past">("upcoming");
  const list = events
    .filter((e) => (when === "upcoming" ? dayDiff(e.end) >= 0 : dayDiff(e.end) < 0))
    .sort((a, b) => (when === "upcoming" ? a.start.getTime() - b.start.getTime() : b.start.getTime() - a.start.getTime()));
  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        title={l("Arrangementer", "Events")}
        meta={<span className="text-sm text-muted-foreground tnum">{events.length}</span>}
        actions={
          <Segmented
            label={l("Vis", "Show")}
            value={when}
            onChange={setWhen}
            options={[
              { value: "upcoming", label: l("Kommende", "Upcoming") },
              { value: "past", label: l("Tidligere", "Past") },
            ]}
          />
        }
      />
      <ul className="mx-5 flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card lg:mx-8">
        {list.map((e) => {
          const taken = e.registrations.filter((r) => r.status === "registered" || r.status === "attended").length;
          const attended = e.registrations.filter((r) => r.status === "attended").length;
          const waiting = e.registrations.filter((r) => r.status === "waitlist").length;
          const days = dayDiff(e.start);
          return (
            <li key={e.id}>
              <button type="button" onClick={() => go({ page: "event", id: e.id })} className="focus-ring-inset group flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-accent/40">
                <DateBlock date={e.start} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{e.title}</span>
                    {days === 1 && <Badge tone="info">{l("I morgen", "Tomorrow")}</Badge>}
                    {days === 0 && <Badge tone="info">{l("I dag", "Today")}</Badge>}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                    <span>{e.kind}</span>
                    <span className="tnum">
                      {fmtTime(e.start, lang)}–{fmtTime(e.end, lang)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} /> {e.place}
                    </span>
                  </span>
                </span>
                <span className="hidden w-48 shrink-0 sm:block">
                  {when === "upcoming" ? (
                    <>
                      <span className="mb-1 flex items-center justify-between text-xs">
                        <span className="tnum">
                          {taken} / {e.capacity} {l("plasser", "seats")}
                        </span>
                        {waiting > 0 && <span className="text-warning-subtle-foreground">{waiting} {l("venter", "waiting")}</span>}
                      </span>
                      <Meter value={taken} max={e.capacity} />
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {attended} {l("møtte", "attended")}
                      {e.evaluation && ` · ${e.evaluation.responses} ${l("svar på evalueringen", "survey answers")}`}
                    </span>
                  )}
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
