// "I dag": the advisor's morning in one screen — what is new, what is due, what is next.
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CalendarDays, Check, FileText, ListChecks, Signature, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { ActivityItem } from "../../components/ActivityItem";
import { Card, Ticker } from "../../components/ui";
import { ME } from "../../data/seed";
import { useT } from "../../i18n/strings";
import { dayDiff, fmtDate, fmtDue, fmtTime, fmtWeekday } from "../../lib/format";
import { go, toggleTask, useStore } from "../../lib/store";

function Kpi({ label, value, sub, icon, onClick, tour }: { label: string; value: ReactNode; sub?: ReactNode; icon: ReactNode; onClick: () => void; tour?: string }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      data-tour={tour}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className="group flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-4 text-left shadow-raised"
    >
      <span className="flex items-start gap-2 text-[13px] leading-snug text-muted-foreground">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <span className="min-w-0">{label}</span>
        <ArrowRight size={14} className="ml-auto opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
      <span className="text-[28px] leading-none font-semibold tracking-tight">{value}</span>
      {sub && <span className="truncate text-xs text-muted-foreground">{sub}</span>}
    </motion.button>
  );
}

export function Today() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const role = useStore((s) => s.role);
  const db = useStore((s) => s.db);
  const me = role === "admin" ? "s2" : ME;
  const first = db.staff.find((s) => s.id === me)!.name.split(" ")[0];
  const received = db.applications.filter((a) => a.stage === "received");
  const myTasks = db.tasks.filter((x) => x.assigneeId === me).sort((a, b) => Number(a.done) - Number(b.done) || a.due.getTime() - b.due.getTime());
  const dueToday = myTasks.filter((x) => !x.done && dayDiff(x.due) <= 0).length;
  const breakfast = db.events.find((e) => e.id === "e1")!;
  const taken = breakfast.registrations.filter((r) => r.status === "registered" || r.status === "attended").length;
  const waiting = breakfast.registrations.filter((r) => r.status === "waitlist").length;
  const toSign = db.applications.filter((a) => a.stage === "recommended").length;
  const upcoming = db.events.filter((e) => dayDiff(e.start) >= 0).sort((a, b) => a.start.getTime() - b.start.getTime());
  const hour = new Date().getHours();
  const greeting = lang === "nb" ? (hour < 10 ? "God morgen" : hour < 17 ? "Hei" : "God kveld") : hour < 12 ? "Good morning" : hour < 17 ? "Hello" : "Good evening";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-1">
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{fmtWeekday(new Date(), lang)}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {greeting}, {first}
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">{t("today.lead")}</p>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi tour="kpi-0" label={t("today.newApps")} icon={<FileText size={15} />} value={<Ticker value={received.length} lang={lang} />} sub={received.at(-1)?.caseNo} onClick={() => go({ page: "apps" })} />
        <Kpi label={t("today.tasksToday")} icon={<ListChecks size={15} />} value={<Ticker value={dueToday} lang={lang} />} sub={myTasks.find((x) => !x.done)?.title} onClick={() => go({ page: "tasks" })} />
        <Kpi
          label={t("today.tomorrow")}
          icon={<CalendarDays size={15} />}
          value={
            <span>
              <Ticker value={taken} lang={lang} />
              <span className="text-lg text-muted-foreground">/{breakfast.capacity}</span>
            </span>
          }
          sub={`${waiting} ${t("today.waitlist")}`}
          onClick={() => go({ page: "event", id: "e1" })}
        />
        <Kpi label={t("today.toSign")} icon={<Signature size={15} />} value={<Ticker value={toSign} lang={lang} />} sub="BankID · innstilte søknader" onClick={() => go({ page: "apps" })} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card className="p-4">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="flex-1 font-semibold">{t("today.myTasks")}</h2>
            <button type="button" className="text-sm text-link hover:underline" onClick={() => go({ page: "tasks" })}>
              {t("today.allTasks")}
            </button>
          </div>
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {myTasks.slice(0, 8).map((task) => (
                <TaskRow key={task.id} id={task.id} />
              ))}
            </AnimatePresence>
          </ul>
        </Card>
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="p-4">
            <h2 className="mb-1 font-semibold">{t("today.feed")}</h2>
            <ul className="flex flex-col">
              <AnimatePresence initial={false}>
                {db.activities.slice(0, 7).map((a, i) => (
                  <ActivityItem key={a.id} a={a} tourId={i === 0 ? "feed-0" : undefined} />
                ))}
              </AnimatePresence>
            </ul>
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">{t("today.upcoming")}</h2>
            <ul className="flex flex-col gap-3">
              {upcoming.map((e) => {
                const n = e.registrations.filter((r) => r.status === "registered" || r.status === "attended").length;
                return (
                  <li key={e.id}>
                    <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => go({ page: "event", id: e.id })}>
                      <span className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-border py-1 leading-tight">
                        <span className="text-[11px] text-muted-foreground uppercase">{fmtDate(e.start, lang).split(" ")[1]}</span>
                        <span className="text-lg font-semibold tnum">{e.start.getDate()}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{e.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {fmtTime(e.start, lang)} · {e.place}
                        </span>
                        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary">
                          <motion.span className="block h-full rounded-full bg-chart-1" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (n / e.capacity) * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                        </span>
                      </span>
                      <span className="w-14 shrink-0 text-right text-sm tnum">
                        {n}/{e.capacity}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function TaskRow({ id }: { id: string }) {
  const lang = useStore((s) => s.lang);
  const task = useStore((s) => s.db.tasks.find((x) => x.id === id))!;
  const org = useStore((s) => s.db.orgs.find((o) => o.id === task.orgId));
  const flashed = useStore((s) => s.flash[id]);
  const overdue = !task.done && dayDiff(task.due) < 0;
  return (
    <motion.li
      layout
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 36 }}
      className={`border-b border-border last:border-0 ${flashed && Date.now() - flashed < 2000 ? "flash" : ""}`}
    >
      <div className="flex items-start gap-3 py-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={task.done}
          aria-label={task.title}
          onClick={() => toggleTask(task.id)}
          className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors ${task.done ? "border-primary bg-primary text-primary-foreground" : "border-input hover:border-foreground"}`}
        >
          <AnimatePresence>
            {task.done && (
              <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 18 }}>
                <Check size={13} strokeWidth={3} />
              </motion.span>
            )}
          </AnimatePresence>
        </button>
        <div className="min-w-0 flex-1">
          <p className={`relative text-sm transition-colors ${task.done ? "text-muted-foreground" : ""}`}>
            {task.title}
            <motion.span className="absolute top-1/2 left-0 h-px bg-muted-foreground" initial={false} animate={{ width: task.done ? "100%" : "0%" }} transition={{ duration: 0.25 }} />
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className={overdue ? "font-medium text-destructive" : ""}>{fmtDue(task.due, lang)}</span>
            {org && (
              <button type="button" className="text-link hover:underline" onClick={() => go({ page: "org", id: org.id })}>
                {org.name}
              </button>
            )}
            {task.fromAi && (
              <span className="inline-flex items-center gap-1 text-info">
                <Sparkles size={12} /> KI-forslag
              </span>
            )}
          </p>
        </div>
      </div>
    </motion.li>
  );
}

export { TaskRow };
