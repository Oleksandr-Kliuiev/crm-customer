// One entry of the shared timeline (architecture §7: every user-visible event lands in `activities`).
import { motion } from "motion/react";
import { CalendarCheck, FileText, Mail, MessageSquareText, NotebookPen, Phone, Signature, Sparkles, Ticket, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import type { Activity, ActivityType } from "../data/types";
import { fmtWhen } from "../lib/format";
import { go, useStore } from "../lib/store";
import { Avatar } from "./ui";

const ICONS: Record<ActivityType, ReactNode> = {
  note: <NotebookPen size={15} />,
  email: <Mail size={15} />,
  submission: <FileText size={15} />,
  phase: <TrendingUp size={15} />,
  task: <MessageSquareText size={15} />,
  meeting: <CalendarCheck size={15} />,
  signature: <Signature size={15} />,
  registration: <Ticket size={15} />,
  call: <Phone size={15} />,
  ai: <Sparkles size={15} />,
};

const TONE: Partial<Record<ActivityType, string>> = {
  submission: "bg-info-subtle text-info-subtle-foreground",
  signature: "bg-success-subtle text-success-subtle-foreground",
  meeting: "bg-warning-subtle text-warning-subtle-foreground",
  ai: "bg-info-subtle text-info-subtle-foreground",
};

export function ActivityItem({ a, showOrg = true, tourId }: { a: Activity; showOrg?: boolean; tourId?: string }) {
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => (a.orgId ? s.db.orgs.find((o) => o.id === a.orgId) : undefined));
  const actor = useStore((s) => s.db.staff.find((p) => p.id === a.actorId));
  const flashed = useStore((s) => s.flash[a.id]);
  const recent = flashed && Date.now() - flashed < 2000;
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className={`relative flex gap-3 rounded-lg px-2 py-2.5 ${recent ? "flash" : ""}`}
      data-tour={tourId}
    >
      <span className={`mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full ${TONE[a.type] ?? "bg-secondary text-muted-foreground"}`}>{ICONS[a.type]}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="min-w-0 flex-1 text-sm font-medium">{a.title}</p>
          <time className="shrink-0 text-xs text-muted-foreground tnum">{fmtWhen(a.at, lang)}</time>
        </div>
        {a.body && <p className="mt-0.5 text-[13px] text-muted-foreground">{a.body}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {showOrg && org && (
            <button type="button" className="font-medium text-link hover:underline" onClick={() => go({ page: "org", id: org.id })} data-tour={tourId ? `${tourId}-org` : undefined}>
              {org.name}
            </button>
          )}
          {a.meta && <span>{a.meta}</span>}
          {actor ? (
            <span className="inline-flex items-center gap-1">
              <Avatar name={actor.name} hue={actor.hue} size={16} />
              {actor.name}
            </span>
          ) : (
            a.actorId === "system" && <span>Automatisk</span>
          )}
        </div>
      </div>
    </motion.li>
  );
}
