// Navigation grouped like design-system §3.2; a jury guest sees only their own reviews.
import { motion } from "motion/react";
import { Building, CalendarCheck, CalendarDays, ClipboardCheck, FileText, LayoutDashboard, ListChecks, Mail, SquareKanban, Users } from "lucide-react";
import type { ReactNode } from "react";
import { ME } from "../data/seed";
import { type Key, useT } from "../i18n/strings";
import { dayDiff } from "../lib/format";
import { go, type Page, useStore } from "../lib/store";

interface Item {
  page: Page;
  key: Key;
  icon: ReactNode;
  count?: number;
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT();
  const route = useStore((s) => s.route);
  const role = useStore((s) => s.role);
  const apps = useStore((s) => s.db.applications);
  const tasks = useStore((s) => s.db.tasks);
  const received = apps.filter((a) => a.stage === "received").length;
  const dueToday = tasks.filter((x) => x.assigneeId === ME && !x.done && dayDiff(x.due) <= 0).length;

  const groups: { label?: Key; items: Item[] }[] =
    role === "jury"
      ? [{ items: [{ page: "jury", key: "nav.jury", icon: <ClipboardCheck size={17} /> }] }]
      : [
          {
            items: [
              { page: "today", key: "nav.today", icon: <LayoutDashboard size={17} /> },
              { page: "tasks", key: "nav.tasks", icon: <ListChecks size={17} />, count: dueToday },
            ],
          },
          {
            label: "nav.register",
            items: [
              { page: "orgs", key: "nav.orgs", icon: <Building size={17} /> },
              { page: "people", key: "nav.people", icon: <Users size={17} /> },
            ],
          },
          {
            label: "nav.programs",
            items: [
              { page: "apps", key: "nav.apps", icon: <SquareKanban size={17} />, count: received },
              { page: "events", key: "nav.events", icon: <CalendarDays size={17} /> },
              { page: "meetings", key: "nav.meetings", icon: <CalendarCheck size={17} /> },
            ],
          },
          {
            label: "nav.channels",
            items: [
              { page: "forms", key: "nav.forms", icon: <FileText size={17} /> },
              { page: "email", key: "nav.email", icon: <Mail size={17} /> },
            ],
          },
        ];

  const active = (p: Page) => route.page === p || (route.page === "org" && p === "orgs") || (route.page === "event" && p === "events");

  return (
    <nav aria-label="Hovedmeny" className="flex flex-col gap-5 px-3 py-4">
      {groups.map((g, gi) => (
        <div key={gi} className="flex flex-col gap-0.5">
          {g.label && <p className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t(g.label)}</p>}
          {g.items.map((it) => (
            <button
              key={it.page}
              type="button"
              aria-current={active(it.page) ? "page" : undefined}
              data-tour={`nav-${it.page}`}
              onClick={() => {
                go({ page: it.page });
                onNavigate?.();
              }}
              className={`relative isolate flex h-9 items-center gap-2.5 rounded-lg px-2 text-left text-[14px] transition-colors ${active(it.page) ? "font-medium text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"}`}
            >
              {active(it.page) && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-sidebar-accent" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
              <span className="relative">{it.icon}</span>
              <span className="relative min-w-0 flex-1 truncate">{t(it.key)}</span>
              {!!it.count && (
                <motion.span
                  key={it.count}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 600, damping: 20 }}
                  className="relative inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tnum"
                >
                  {it.count}
                </motion.span>
              )}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
