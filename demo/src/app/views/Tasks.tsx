// Tasks grouped by due date (Forfalt · I dag · I morgen · Senere · Fullført), with a quick add at the top.
import { AnimatePresence, motion } from "motion/react";
import { AlarmClock, Check, CornerDownLeft, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Menu, MenuItem } from "../../components/float";
import { Avatar, IconButton, Segmented } from "../../components/ui";
import type { Task } from "../../data/types";
import { useL } from "../../i18n/l";
import { at, dayDiff, fmtDue } from "../../lib/format";
import { addTask, go, useStore } from "../../lib/store";
import { completeTask, myId, reopenTask, snoozeTask } from "../../lib/work";
import { PageHeader } from "../chrome";

function Row({ t, showOwner }: { t: Task; showOwner: boolean }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === t.orgId));
  const owner = useStore((s) => s.db.staff.find((x) => x.id === t.assigneeId));
  const flashed = useStore((s) => s.flash[t.id]);
  const overdue = !t.done && dayDiff(t.due) < 0;
  return (
    <motion.li layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ type: "spring", stiffness: 420, damping: 40 }} className="overflow-hidden">
      <div className={`group flex items-center gap-3 px-4 py-2.5 hover:bg-accent/40 ${flashed && Date.now() - flashed < 2000 ? "flash" : ""}`}>
        <button
          type="button"
          role="checkbox"
          aria-checked={t.done}
          aria-label={t.title}
          onClick={() => (t.done ? reopenTask(t.id) : completeTask(t.id))}
          className={`focus-ring relative inline-flex size-[18px] shrink-0 items-center justify-center rounded-full border transition-colors after:absolute after:-inset-2 ${t.done ? "border-primary bg-primary text-primary-foreground" : "border-input text-transparent hover:border-foreground hover:text-muted-foreground"}`}
        >
          <Check size={11} strokeWidth={3.2} />
        </button>
        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm ${t.done ? "text-muted-foreground line-through decoration-muted-foreground/50" : ""}`}>{t.title}</p>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            {showOwner && owner && (
              <span className="inline-flex items-center gap-1">
                <Avatar name={owner.name} id={owner.id} size={14} /> {owner.name}
              </span>
            )}
            {org && (
              <button type="button" onClick={() => go({ page: "org", id: org.id })} className="focus-ring truncate rounded hover:text-foreground hover:underline">
                {org.name}
              </button>
            )}
            {t.fromAi && (
              <span className="inline-flex items-center gap-1 text-info-subtle-foreground">
                <Sparkles size={11} /> {l("Fra KI-forslag", "From AI suggestion")}
              </span>
            )}
          </p>
        </div>
        <span className={`shrink-0 text-xs tnum ${overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}>{fmtDue(t.due, lang)}</span>
        {!t.done && (
          <Menu
            label={l("Utsett", "Snooze")}
            placement="bottom-end"
            width={200}
            trigger={(p) => (
              <IconButton {...p} label={l("Utsett", "Snooze")} size="sm">
                <AlarmClock size={15} />
              </IconButton>
            )}
          >
            <MenuItem onSelect={() => snoozeTask(t.id, "tomorrow")} hint="16:00">
              {l("I morgen", "Tomorrow")}
            </MenuItem>
            <MenuItem onSelect={() => snoozeTask(t.id, "nextWeek")} hint={l("mandag", "Monday")}>
              {l("Neste uke", "Next week")}
            </MenuItem>
          </Menu>
        )}
      </div>
    </motion.li>
  );
}

export function Tasks() {
  const l = useL();
  const tasks = useStore((s) => s.db.tasks);
  const route = useStore((s) => s.route);
  const [scope, setScope] = useState<"me" | "team">("me");
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const me = myId();
  useEffect(() => {
    if (route.tab === "new") input.current?.focus();
  }, [route.tab]);
  const mine = tasks.filter((t) => (scope === "me" ? t.assigneeId === me : true));
  const groups: [string, Task[], string?][] = [
    [l("Forfalt", "Overdue"), mine.filter((t) => !t.done && dayDiff(t.due) < 0), "text-destructive"],
    [l("I dag", "Today"), mine.filter((t) => !t.done && dayDiff(t.due) === 0)],
    [l("I morgen", "Tomorrow"), mine.filter((t) => !t.done && dayDiff(t.due) === 1)],
    [l("Senere", "Later"), mine.filter((t) => !t.done && dayDiff(t.due) > 1)],
    [l("Fullført", "Completed"), mine.filter((t) => t.done)],
  ];
  return (
    <div className="mx-auto max-w-3xl pb-6">
      <PageHeader
        title={l("Oppgaver", "Tasks")}
        meta={<span className="text-sm text-muted-foreground tnum">{mine.filter((t) => !t.done).length}</span>}
        actions={
          <Segmented
            label={l("Vis", "Show")}
            value={scope}
            onChange={setScope}
            options={[
              { value: "me", label: l("Mine", "Mine") },
              { value: "team", label: l("Teamet", "Team") },
            ]}
          />
        }
      />
      <div className="flex flex-col gap-4 px-5 lg:px-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            addTask({ title: draft.trim(), due: at(0, 16) });
            setDraft("");
          }}
          className="flex items-center gap-3 rounded-xl border border-input bg-card px-4 shadow-raised focus-within:border-ring"
        >
          <span className="inline-flex size-[18px] shrink-0 rounded-full border border-dashed border-input" />
          <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={l("Ny oppgave … frist i dag kl. 16", "New task … due today at 16:00")} aria-label={l("Ny oppgave", "New task")} className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          <CornerDownLeft size={15} className="text-muted-foreground" />
        </form>
        {groups
          .filter(([, list]) => list.length)
          .map(([label, list, tone]) => (
            <section key={label} className="overflow-hidden rounded-xl border border-border bg-card">
              <h2 className={`px-4 pt-3 pb-1 text-xs font-medium ${tone ?? "text-muted-foreground"}`}>
                {label} <span className="tnum">{list.length}</span>
              </h2>
              <ul className="pb-1.5">
                <AnimatePresence initial={false}>
                  {list.map((t) => (
                    <Row key={t.id} t={t} showOwner={scope === "team"} />
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          ))}
      </div>
    </div>
  );
}
