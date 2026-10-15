// Møter: Microsoft Bookings (already in the M365 licence) is the booking page; bookings land in the CRM with a Teams
// link, and the week shows what is booked.
import { motion } from "motion/react";
import { CalendarCheck, Copy, MapPin, Video } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, Button, Card, CardHeader } from "../../components/ui";
import { useL } from "../../i18n/l";
import { addDays, dayDiff, fmtDate, fmtTime, NOW } from "../../lib/format";
import { addActivity, go, toast, useStore } from "../../lib/store";
import { PageHeader } from "../chrome";

const HOURS = ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00"];

export function Meetings() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const meetings = useStore((s) => s.db.meetings);
  const orgs = useStore((s) => s.db.orgs);
  const staff = useStore((s) => s.db.staff);
  const days = Array.from({ length: 7 }, (_, i) => addDays(NOW, i + 1))
    .filter((d) => d.getDay() !== 0 && d.getDay() !== 6)
    .slice(0, 5);
  const [booked, setBooked] = useState<Set<string>>(() => new Set(["0-10:00", "1-13:00", "2-09:00", "2-14:00"]));
  const upcoming = meetings.filter((m) => m.end.getTime() > Date.now()).sort((a, b) => a.start.getTime() - b.start.getTime());

  const book = (key: string, label: string) => {
    if (booked.has(key)) return;
    setBooked(new Set([...booked, key]));
    addActivity({ type: "meeting", at: new Date(), orgId: "o6", actorId: "s1", title: l("Møte booket via Microsoft Bookings", "Meeting booked via Microsoft Bookings"), meta: `Kari Nordvik · ${label} · Teams` });
    toast({ title: l("Ny booking for Kari Nordvik", "New booking for Kari Nordvik"), body: `Kvernhus Mat AS · ${label}`, tone: "info" });
  };

  return (
    <div className="mx-auto max-w-[1180px] pb-6">
      <PageHeader
        title={l("Møter", "Meetings")}
        meta={<Badge tone="info">{l("Microsoft Bookings · inkludert i Microsoft 365", "Microsoft Bookings · included in Microsoft 365")}</Badge>}
        actions={
          <Button size="sm" icon={<Copy size={15} />} onClick={() => toast({ title: l("Bookinglenken er kopiert", "Booking link copied"), body: "outlook.office.com/bookwithme/kari-nordvik", tone: "success" })}>
            {l("Kopier bookinglenke", "Copy booking link")}
          </Button>
        }
      />
      <div className="grid gap-4 px-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:px-8">
        <Card>
          <CardHeader title={l("Slik ser gründeren bookingsiden", "What the founder sees")}>
            <span className="text-xs text-muted-foreground">{l("Trykk en ledig tid", "Press a free slot")}</span>
          </CardHeader>
          <div className="overflow-x-auto px-4 pb-4">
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
                        whileTap={taken ? undefined : { scale: 0.95 }}
                        disabled={taken}
                        onClick={() => book(key, `${fmtDate(d, lang)} ${h}`)}
                        className={`focus-ring h-9 rounded-md border text-[13px] tnum transition-colors ${taken ? "border-transparent bg-secondary text-muted-foreground line-through" : "border-border hover:border-ring hover:bg-selected"}`}
                      >
                        {h}
                      </motion.button>
                    );
                  })}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{l("Ledige tider hentes fra rådgivernes Outlook-kalendere. Teams-lenke legges ved automatisk.", "Free slots come from the advisors' Outlook calendars. A Teams link is added automatically.")}</p>
          </div>
        </Card>
        <Card>
          <CardHeader icon={<CalendarCheck size={15} />} title={l("Kommende møter", "Upcoming meetings")} count={upcoming.length} />
          <ul className="divide-y divide-border">
            {upcoming.map((m) => {
              const org = orgs.find((o) => o.id === m.orgId);
              const owner = staff.find((s) => s.id === m.ownerId);
              return (
                <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-16 shrink-0 text-xs text-muted-foreground tnum">
                    <span className="block font-medium text-foreground">{dayDiff(m.start) === 0 ? l("I dag", "Today") : dayDiff(m.start) === 1 ? l("I morgen", "Tomorrow") : fmtDate(m.start, lang)}</span>
                    {fmtTime(m.start, lang)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{m.title}</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {org && (
                        <button type="button" onClick={() => go({ page: "org", id: org.id })} className="focus-ring truncate rounded hover:underline">
                          {org.name}
                        </button>
                      )}
                      {m.online ? <Video size={12} /> : <MapPin size={12} />}
                    </span>
                  </span>
                  {owner && <Avatar name={owner.name} id={owner.id} size={22} />}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
