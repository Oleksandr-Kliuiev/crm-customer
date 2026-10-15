// «Innsjekk» (design-system §4.6) for a tablet at the door: search focused on open, 44 px targets, «Møtt» in one tap
// with «Angre», and a live count.
import { AnimatePresence, motion } from "motion/react";
import { Check, Search, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Button, Meter, Ticker } from "../../../components/ui";
import type { EventItem, Registration } from "../../../data/types";
import { useL } from "../../../i18n/l";
import { fullName, toggleAttendance } from "../../../lib/actions";
import { toast, useStore } from "../../../lib/store";

export function CheckIn({ ev, registered }: { ev: EventItem; registered: Registration[] }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const persons = useStore((s) => s.db.persons);
  const orgs = useStore((s) => s.db.orgs);
  const [q, setQ] = useState("");
  const attended = registered.filter((r) => r.status === "attended").length;
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return registered.filter((r) => !term || fullName(persons.find((p) => p.id === r.personId)).toLowerCase().includes(term));
  }, [registered, persons, q]);

  return (
    <section className="rounded-2xl border border-border bg-sunken p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={l("Søk etter navn ved døren …", "Search by name at the door …")}
            aria-label={l("Søk etter deltaker", "Search for participant")}
            className="h-12 w-full rounded-xl border border-input bg-background pr-4 pl-11 text-base placeholder:text-muted-foreground focus-visible:border-ring"
          />
        </div>
        <div className="flex min-w-48 flex-col gap-1.5 rounded-xl bg-background px-4 py-2.5">
          <span className="text-sm font-medium tnum" role="status">
            <Ticker value={attended} lang={lang} /> {l("av", "of")} {registered.length} {l("møtt", "attended")}
          </span>
          <Meter value={attended} max={registered.length} tone="success" />
        </div>
        <Button size="lg" icon={<UserPlus size={17} />} onClick={() => toast({ title: l("Legg til på stedet", "Add on the spot"), body: l("Navn, e-post og samtykke", "Name, email and consent") })}>
          {l("Legg til på stedet", "Add on the spot")}
        </Button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {list.slice(0, 18).map((r, idx) => {
          const p = persons.find((x) => x.id === r.personId);
          const org = orgs.find((o) => o.id === p?.orgId);
          const on = r.status === "attended";
          return (
            <li key={r.personId}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                aria-pressed={on}
                data-tour={`checkin-${idx}`}
                onClick={() => {
                  toggleAttendance(ev.id, r.personId);
                  if (!on) toast({ title: l(`${fullName(p)} har møtt`, `${fullName(p)} checked in`), undoMs: 10_000 }, { undo: () => toggleAttendance(ev.id, r.personId) });
                }}
                className={`focus-ring flex min-h-16 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${on ? "border-success/50 bg-success-subtle" : "border-border bg-background hover:border-foreground/20"}`}
              >
                <Avatar name={fullName(p)} id={p?.id} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{fullName(p)}</span>
                  <span className="block truncate text-xs text-muted-foreground">{org?.name ?? p?.title}</span>
                </span>
                <span className={`relative inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${on ? "border-success bg-success text-success-foreground" : "border-input text-transparent"}`}>
                  <AnimatePresence>
                    {on && (
                      <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 20 }}>
                        <Check size={18} strokeWidth={3} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
              </motion.button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{l("Store trykkflater for nettbrett ved inngangen. «Møtt» kan angres med et nytt trykk.", "Large targets for a tablet at the entrance. «Attended» can be undone with another tap.")}</p>
    </section>
  );
}
