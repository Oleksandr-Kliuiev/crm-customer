// Events: capacity at a glance; past events show their evaluation.
import { motion } from "motion/react";
import { CalendarDays, MapPin } from "lucide-react";
import { Badge, Card } from "../../components/ui";
import { useT } from "../../i18n/strings";
import { dayDiff, fmtDate, fmtTime } from "../../lib/format";
import { go, useStore } from "../../lib/store";

export function Events() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const events = useStore((s) => s.db.events);
  const sorted = [...events].sort((a, b) => a.start.getTime() - b.start.getTime());
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("events.title")}</h1>
      <motion.ul initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }} className="grid gap-3 md:grid-cols-2">
        {sorted.map((e) => {
          const taken = e.registrations.filter((r) => r.status === "registered" || r.status === "attended").length;
          const waiting = e.registrations.filter((r) => r.status === "waitlist").length;
          const past = dayDiff(e.end) < 0;
          const days = dayDiff(e.start);
          return (
            <motion.li key={e.id} variants={{ hide: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}>
              <button type="button" onClick={() => go({ page: "event", id: e.id })} className="w-full text-left">
                <Card className="flex flex-col gap-3 p-4 transition-shadow hover:shadow-overlay">
                  <div className="flex items-center gap-2">
                    <Badge tone={past ? "neutral" : days <= 1 ? "warning" : "info"}>{past ? "Avsluttet" : days === 0 ? "I dag" : days === 1 ? "I morgen" : `Om ${days} dager`}</Badge>
                    <span className="text-xs text-muted-foreground">{e.kind}</span>
                  </div>
                  <h2 className="font-semibold">{e.title}</h2>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays size={13} /> {fmtDate(e.start, lang)} kl. {fmtTime(e.start, lang)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} /> {e.place}
                    </span>
                  </p>
                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="tnum">
                        {past ? `${e.registrations.filter((r) => r.status === "attended").length} møtte` : `${taken} av ${e.capacity} plasser`}
                      </span>
                      {waiting > 0 && <span className="text-muted-foreground">{waiting} på venteliste</span>}
                      {e.evaluation && <span className="text-muted-foreground">Evaluering: {e.evaluation.responses} svar</span>}
                    </div>
                    <span className="block h-2 overflow-hidden rounded-full bg-secondary">
                      <motion.span className={`block h-full rounded-full ${taken >= e.capacity ? "bg-warning" : "bg-chart-1"}`} initial={{ width: 0 }} animate={{ width: `${Math.min(100, (taken / e.capacity) * 100)}%` }} transition={{ type: "spring", stiffness: 90, damping: 18, delay: 0.15 }} />
                    </span>
                  </div>
                </Card>
              </button>
            </motion.li>
          );
        })}
      </motion.ul>
    </div>
  );
}
