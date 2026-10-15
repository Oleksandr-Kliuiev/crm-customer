// The shared timeline (design-system §4.4): newest first, grouped «I dag / I går / Uke 41 / Oktober 2026», a rail of
// typed icons, e-mail delivery as quiet status marks and system noise folded into one line.
import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck, Check, ChevronDown, FileText, Mail, MousePointerClick, NotebookPen, Phone, Signature, Sparkles, Ticket, TrendingUp } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { Activity, ActivityType } from "../data/types";
import { useL } from "../i18n/l";
import { dayDiff, fmtTime, fmtWhen, type Lang } from "../lib/format";
import { go, useStore } from "../lib/store";
import { Avatar } from "./ui";

const ICON: Record<ActivityType, ReactNode> = {
  note: <NotebookPen size={14} />,
  email: <Mail size={14} />,
  submission: <FileText size={14} />,
  phase: <TrendingUp size={14} />,
  task: <Check size={14} />,
  meeting: <CalendarCheck size={14} />,
  signature: <Signature size={14} />,
  registration: <Ticket size={14} />,
  call: <Phone size={14} />,
  ai: <Sparkles size={14} />,
};

const TONE: Record<ActivityType, string> = {
  note: "bg-secondary text-foreground",
  email: "tone-2",
  submission: "tone-5",
  phase: "bg-secondary text-muted-foreground",
  task: "bg-secondary text-muted-foreground",
  meeting: "tone-4",
  signature: "bg-success-subtle text-success-subtle-foreground",
  registration: "tone-6",
  call: "tone-3",
  ai: "bg-info-subtle text-info-subtle-foreground",
};

export type FilterKey = "all" | "notes" | "email" | "meetings" | "forms" | "events" | "signing" | "system";

export const FILTER_OF: Record<ActivityType, FilterKey> = {
  note: "notes",
  call: "notes",
  ai: "notes",
  email: "email",
  meeting: "meetings",
  submission: "forms",
  registration: "events",
  signature: "signing",
  phase: "system",
  task: "system",
};

function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86_400_000 + 1) / 7);
}

export function weekOf(d: Date): number {
  return isoWeek(d);
}

function groupLabel(d: Date, lang: Lang): string {
  const diff = dayDiff(d);
  if (diff === 0) return lang === "nb" ? "I dag" : "Today";
  if (diff === -1) return lang === "nb" ? "I går" : "Yesterday";
  if (diff > -42) return `${lang === "nb" ? "Uke" : "Week"} ${isoWeek(d)}`;
  const s = new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { month: "long", year: "numeric" }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** E-mail meta such as «Levert · klikket lenken» becomes small status marks. */
function EmailStatus({ meta }: { meta: string }) {
  const parts = meta.split(" · ");
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
      {parts.map((p) => {
        const click = /klikk/i.test(p);
        const unsure = /usikker/i.test(p);
        return (
          <span key={p} className={`inline-flex items-center gap-1 ${click ? "text-foreground" : ""}`}>
            {click ? <MousePointerClick size={12} className="text-success" /> : <Check size={12} className={unsure ? "text-muted-foreground" : "text-success"} />}
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </span>
        );
      })}
    </span>
  );
}

export function TimelineItem({ a, showOrg = false, last = false, tour, compact = false }: { a: Activity; showOrg?: boolean; last?: boolean; tour?: string; compact?: boolean }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => (a.orgId ? s.db.orgs.find((o) => o.id === a.orgId) : undefined));
  const actor = useStore((s) => s.db.staff.find((p) => p.id === a.actorId));
  const flashed = useStore((s) => s.flash[a.id]);
  const recent = !!flashed && Date.now() - flashed < 2200;
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 36 }}
      className={`relative flex gap-3 ${compact ? "pb-3" : "pb-4"}`}
      data-tour={tour}
    >
      {!last && <span className="absolute top-8 bottom-0 left-[13px] w-px bg-border" aria-hidden="true" />}
      <span className={`relative z-10 mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full ring-4 ring-background ${TONE[a.type]}`}>{ICON[a.type]}</span>
      <div className={`min-w-0 flex-1 rounded-lg ${recent ? "flash" : ""}`}>
        <div className="flex items-baseline gap-3">
          <p className="min-w-0 flex-1 text-[13.5px] leading-snug font-medium">{a.title}</p>
          <time dateTime={a.at.toISOString()} title={a.at.toLocaleString(lang === "nb" ? "nb-NO" : "en-GB")} className="shrink-0 text-xs text-muted-foreground tnum">
            {compact ? fmtWhen(a.at, lang) : dayDiff(a.at) >= -1 ? fmtTime(a.at, lang) : fmtWhen(a.at, lang)}
          </time>
        </div>
        {a.body && !compact && <p className="mt-1.5 rounded-lg bg-secondary/70 px-3 py-2 text-[13px] leading-relaxed text-foreground/90">{a.body}</p>}
        {a.body && compact && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{a.body}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {showOrg && org && (
            <button type="button" className="focus-ring rounded font-medium text-foreground hover:underline" onClick={() => go({ page: "org", id: org.id })} data-tour={tour ? `${tour}-org` : undefined}>
              {org.name}
            </button>
          )}
          {a.meta && (a.type === "email" ? <EmailStatus meta={a.meta} /> : <span>{a.meta}</span>)}
          {actor ? (
            <span className="inline-flex items-center gap-1">
              <Avatar name={actor.name} id={actor.id} size={16} />
              {actor.name}
            </span>
          ) : (
            a.actorId === "system" && <span>{l("Automatisk", "Automatic")}</span>
          )}
        </div>
      </div>
    </motion.li>
  );
}

/** Day groups with the noise of consecutive system changes folded into «+3 statusendringer». */
export function Timeline({ items, showOrg = false }: { items: Activity[]; showOrg?: boolean }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const groups = useMemo(() => {
    const out: { label: string; rows: (Activity | { fold: string; list: Activity[] })[] }[] = [];
    for (const a of items) {
      const label = groupLabel(a.at, lang);
      let g = out.at(-1);
      if (!g || g.label !== label) {
        g = { label, rows: [] };
        out.push(g);
      }
      const prev = g.rows.at(-1);
      if (a.type === "phase" && prev && !("fold" in prev) && prev.type === "phase") {
        g.rows[g.rows.length - 1] = { fold: prev.id, list: [prev, a] };
      } else if (a.type === "phase" && prev && "fold" in prev) {
        prev.list.push(a);
      } else g.rows.push(a);
    }
    return out;
  }, [items, lang]);

  if (!items.length) return <p className="py-8 text-center text-sm text-muted-foreground">{l("Ingen aktivitet med dette filteret", "No activity for this filter")}</p>;

  return (
    <div className="flex flex-col gap-1">
      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h3 className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            {g.label}
            <span className="h-px flex-1 bg-border" aria-hidden="true" />
          </h3>
          <ol>
            <AnimatePresence initial={false}>
              {g.rows.map((r, i) => {
                const last = i === g.rows.length - 1;
                if (!("fold" in r)) return <TimelineItem key={r.id} a={r} showOrg={showOrg} last={last} />;
                const isOpen = open.has(r.fold);
                return isOpen ? (
                  r.list.map((a, j) => <TimelineItem key={a.id} a={a} showOrg={showOrg} last={last && j === r.list.length - 1} />)
                ) : (
                  <li key={r.fold} className="relative flex gap-3 pb-4">
                    {!last && <span className="absolute top-8 bottom-0 left-[13px] w-px bg-border" aria-hidden="true" />}
                    <span className="relative z-10 mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground ring-4 ring-background">
                      <TrendingUp size={14} />
                    </span>
                    <button type="button" onClick={() => setOpen(new Set([...open, r.fold]))} className="focus-ring inline-flex items-center gap-1 self-center rounded text-[13px] text-muted-foreground hover:text-foreground">
                      +{r.list.length} {l("statusendringer", "status changes")}
                      <ChevronDown size={14} />
                    </button>
                  </li>
                );
              })}
            </AnimatePresence>
          </ol>
        </section>
      ))}
    </div>
  );
}
