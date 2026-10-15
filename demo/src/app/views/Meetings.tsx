// Meetings: Microsoft Bookings (already in the M365 licence) as the booking page; bookings flow into the CRM.
import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck, Video } from "lucide-react";
import { useState } from "react";
import { ActivityItem } from "../../components/ActivityItem";
import { Badge, Card } from "../../components/ui";
import { addDays, fmtDate, NOW } from "../../lib/format";
import { addActivity, toast, useStore } from "../../lib/store";

const HOURS = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00"];

export function Meetings() {
  const lang = useStore((s) => s.lang);
  const activities = useStore((s) => s.db.activities);
  const days = Array.from({ length: 5 }, (_, i) => addDays(NOW, i + 1)).filter((d) => d.getDay() !== 0 && d.getDay() !== 6);
  const [booked, setBooked] = useState<Set<string>>(() => new Set(["0-10:00", "1-13:00", "2-09:00", "2-14:00"]));
  const meetings = activities.filter((a) => a.type === "meeting").slice(0, 6);

  const book = (key: string, label: string) => {
    if (booked.has(key)) return;
    setBooked(new Set([...booked, key]));
    addActivity({ type: "meeting", at: new Date(), orgId: "o6", actorId: "s1", title: "Møte booket via Microsoft Bookings", meta: `Kari Nordvik · ${label} · Teams` });
    toast({ title: "Ny booking for Kari Nordvik", body: `Kvernhus Mat AS · ${label}`, tone: "info" });
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">Møter</p>
          <h1 className="text-2xl font-semibold tracking-tight">Booking via Microsoft Bookings</h1>
        </div>
        <Badge tone="info">Inkludert i Microsoft 365 · ingen ekstra lisens</Badge>
      </header>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="p-4">
          <p className="mb-1 text-sm font-semibold">Slik ser gründeren bookingsiden</p>
          <p className="mb-3 text-xs text-muted-foreground">Ledige tider hentes fra rådgivernes Outlook-kalendere. Trykk en ledig tid for å booke som en ekstern.</p>
          <div className="overflow-x-auto">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(76px,1fr))` }}>
              {days.map((d, di) => (
                <div key={di} className="flex flex-col gap-1.5">
                  <p className="text-center text-xs font-medium text-muted-foreground first-letter:uppercase">{new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { weekday: "short", day: "numeric" }).format(d)}</p>
                  {HOURS.map((h) => {
                    const key = `${di}-${h}`;
                    const taken = booked.has(key);
                    return (
                      <motion.button
                        key={h}
                        type="button"
                        whileTap={taken ? undefined : { scale: 0.94 }}
                        disabled={taken}
                        onClick={() => book(key, `${fmtDate(d, lang)} kl. ${h}`)}
                        className={`h-9 rounded-lg border text-[13px] tnum transition-colors ${taken ? "border-transparent bg-secondary text-muted-foreground line-through" : "border-border hover:border-ring hover:bg-selected"}`}
                      >
                        <AnimatePresence mode="wait">
                          <motion.span key={String(taken)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                            {h}
                          </motion.span>
                        </AnimatePresence>
                      </motion.button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <CalendarCheck size={16} /> Bookinger i CRM
          </p>
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {meetings.map((a) => (
                <ActivityItem key={a.id} a={a} />
              ))}
            </AnimatePresence>
          </ul>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Video size={13} /> Teams-lenke legges ved automatisk. Avbestilling frigjør tiden igjen.
          </p>
        </Card>
      </div>
    </div>
  );
}
