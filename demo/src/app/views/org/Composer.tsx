// Composer (design-system §4.4): «Notat | Oppgave | Logg samtale | KI: notat → oppgaver», linked to the record, saved
// with ⌘↵. The AI mode suggests tasks; nothing is stored until the advisor accepts (§6.7).
import { AnimatePresence, motion } from "motion/react";
import { AtSign, Check, CornerDownLeft, Link2, NotebookPen, Phone, Sparkles, SquareCheck, X } from "lucide-react";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Avatar, Button } from "../../../components/ui";
import { ME } from "../../../data/seed";
import { useL } from "../../../i18n/l";
import { addNote } from "../../../lib/actions";
import { notesToTasks, type AiSource, type TaskSuggestion } from "../../../lib/ai";
import { addDays, at, fmtDue, NOW } from "../../../lib/format";
import { addActivity, addTask, getState, toast, useStore } from "../../../lib/store";

export type ComposerMode = "note" | "task" | "call" | "ai";

export interface ComposerHandle {
  focus(mode: ComposerMode): void;
}

const SAMPLE_NOTE =
  "Møte med Ingrid og Per. De vil søke Vekstprogrammet før fristen 1. des, men budsjettet er ikke klart – trenger hjelp med likviditetsplan. " +
  "Per spurte om lab-tilgang hos universitetet. Jeg lovet å sende mal for samarbeidsavtale i morgen. Følge opp etter frokostmøtet.";

const PREPARED: TaskSuggestion[] = [
  { title: "Sende mal for samarbeidsavtale til Ingrid Haugland", dueInDays: 1 },
  { title: "Gå gjennom likviditetsplan og budsjett med Havbris", dueInDays: 7 },
  { title: "Avklare lab-tilgang hos universitetet for Per Hjelle", dueInDays: 5 },
  { title: "Følge opp Havbris etter frokostmøtet", dueInDays: 2 },
];

export const Composer = forwardRef<ComposerHandle, { orgId: string }>(function Composer({ orgId }, ref) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === orgId));
  const [mode, setMode] = useState<ComposerMode>("note");
  const [text, setText] = useState("");
  const [days, setDays] = useState(1);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<(TaskSuggestion & { on: boolean })[] | null>(null);
  const [source, setSource] = useState<AiSource | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({
    focus(m) {
      setMode(m);
      requestAnimationFrame(() => area.current?.focus());
    },
  }));

  const modes: [ComposerMode, string, React.ReactNode][] = [
    ["note", l("Notat", "Note"), <NotebookPen key="n" size={14} />],
    ["task", l("Oppgave", "Task"), <SquareCheck key="t" size={14} />],
    ["call", l("Logg samtale", "Log call"), <Phone key="c" size={14} />],
    ["ai", l("KI: notat → oppgaver", "AI: note → tasks"), <Sparkles key="a" size={14} />],
  ];

  const save = () => {
    const body = text.trim();
    if (!body && mode !== "ai") return;
    if (mode === "note") addNote(orgId, l("Notat", "Note"), body);
    if (mode === "call") addActivity({ type: "call", at: new Date(), orgId, actorId: ME, title: l("Samtale logget", "Call logged"), body });
    if (mode === "task") {
      addTask({ title: body, due: at(days, 16), orgId });
      toast({ title: l("Oppgaven er lagt til", "Task added"), body, tone: "success" });
    }
    if (mode === "ai") return run();
    setText("");
  };

  const run = async () => {
    setBusy(true);
    setSuggestions(null);
    const { tasks, source } = await notesToTasks(text || SAMPLE_NOTE, PREPARED);
    setSuggestions(tasks.map((t) => ({ ...t, on: true })));
    setSource(source);
    setBusy(false);
  };

  const accept = () => {
    const chosen = (suggestions ?? []).filter((s) => s.on);
    chosen.forEach((s, i) => window.setTimeout(() => addTask({ title: s.title, due: at(s.dueInDays ?? 3, 16), orgId, fromAi: true }), i * 120));
    addNote(orgId, l("Møtenotat", "Meeting note"), text || SAMPLE_NOTE);
    addActivity({ type: "ai", at: new Date(), orgId, actorId: ME, title: l(`${chosen.length} oppgaver fra KI-forslag godkjent`, `${chosen.length} tasks from AI suggestion accepted`), meta: l("Notatet er lagret i tidslinjen", "The note is saved to the timeline") });
    toast({ title: l(`${chosen.length} oppgaver lagt til`, `${chosen.length} tasks added`), body: l("Under «Mine oppgaver» på I dag", "Under «My tasks» on Today"), tone: "success" });
    setSuggestions(null);
    setText("");
  };

  const me = getState().db.staff.find((s) => s.id === ME)!;

  return (
    <div className="rounded-xl border border-border bg-card shadow-raised focus-within:border-ring/60">
      <div role="tablist" aria-label={l("Type", "Type")} className="flex flex-wrap gap-0.5 border-b border-border px-2 pt-1.5">
        {modes.map(([m, label, icon]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => (setMode(m), m === "ai" && !text && setText(orgId === "o1" ? SAMPLE_NOTE : ""), requestAnimationFrame(() => area.current?.focus()))}
            className={`focus-ring-inset relative -mb-px inline-flex h-8 items-center gap-1.5 rounded-t-md px-2.5 text-[13px] ${mode === m ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {icon}
            {label}
            {mode === m && <motion.span layoutId={`composer-${orgId}`} className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-foreground" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
          </button>
        ))}
      </div>
      <div className="px-3 pt-2.5">
        <textarea
          ref={area}
          data-tour="composer-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              save();
            }
          }}
          rows={mode === "ai" ? 4 : mode === "task" ? 1 : 3}
          placeholder={mode === "task" ? l("Hva skal gjøres?", "What needs doing?") : mode === "call" ? l("Hva handlet samtalen om?", "What was the call about?") : mode === "ai" ? l("Lim inn et uformelt møtenotat …", "Paste an informal meeting note …") : l("Skriv et notat … bruk @ for å nevne en kollega", "Write a note … use @ to mention a colleague")}
          aria-label={l("Tekst", "Text")}
          className="block w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-1 pb-2.5">
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-secondary pr-1 pl-1.5 text-xs">
          <Link2 size={12} className="text-muted-foreground" />
          {org?.name}
          <X size={12} className="text-muted-foreground" aria-hidden="true" />
        </span>
        <button type="button" className="focus-ring inline-flex h-6 items-center gap-1 rounded-full px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
          <AtSign size={12} /> {l("Person", "Person")}
        </button>
        {mode === "task" && (
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={l("Frist", "Due")} className="h-6 rounded-md border border-input bg-control-fill px-1.5 text-xs">
            <option value={0}>{l("I dag", "Today")}</option>
            <option value={1}>{l("I morgen", "Tomorrow")}</option>
            <option value={7}>{l("Om en uke", "In a week")}</option>
          </select>
        )}
        <span className="flex-1" />
        <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
          <Avatar name={me.name} id={me.id} size={16} /> {l("nå", "now")}
        </span>
        <Button size="xs" variant="primary" onClick={save} loading={busy} data-tour="composer-save" icon={mode === "ai" ? <Sparkles size={13} /> : <CornerDownLeft size={13} />} disabled={mode !== "ai" && !text.trim()}>
          {mode === "ai" ? (busy ? l("Leser notatet …", "Reading the note …") : l("Lag oppgaver", "Create tasks")) : l("Lagre", "Save")}
        </Button>
      </div>
      <AnimatePresence>
        {mode === "ai" && suggestions && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mx-3 mb-3 rounded-lg border border-info/25 bg-info-subtle/50 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-info-subtle-foreground">
                <Sparkles size={13} /> {l("KI-forslag", "AI suggestion")} · {source === "live" ? l("generert nå", "generated now") : l("eksempel", "example")} · {l("kilde: notatet over", "source: the note above")}
              </p>
              <motion.ul initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.07 } } }} className="flex flex-col">
                {suggestions.map((s, i) => (
                  <motion.li key={i} variants={{ hide: { opacity: 0, x: -6 }, show: { opacity: 1, x: 0 } }}>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1.5 hover:bg-background/60">
                      <input type="checkbox" checked={s.on} onChange={() => setSuggestions((cur) => cur!.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} className="size-4 accent-[var(--primary)]" />
                      <span className="min-w-0 flex-1 text-[13px]">{s.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{fmtDue(addDays(NOW, s.dueInDays ?? 3), lang)}</span>
                    </label>
                  </motion.li>
                ))}
              </motion.ul>
              <div className="mt-2 flex justify-end gap-1.5">
                <Button size="xs" variant="ghost" onClick={() => setSuggestions(null)}>
                  {l("Forkast", "Dismiss")}
                </Button>
                <Button size="xs" variant="primary" icon={<Check size={13} />} onClick={accept}>
                  {l(`Godta ${suggestions.filter((s) => s.on).length}`, `Accept ${suggestions.filter((s) => s.on).length}`)}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
