// Composer on a record (design-system §4.4): note, task, or let AI turn a messy meeting note into tasks to approve.
import { AnimatePresence, motion } from "motion/react";
import { Check, Loader, NotebookPen, Sparkles, SquareCheck } from "lucide-react";
import { useState } from "react";
import { Button, inputClass } from "../../components/ui";
import { ME } from "../../data/seed";
import { addNote } from "../../lib/actions";
import { notesToTasks, type AiSource, type TaskSuggestion } from "../../lib/ai";
import { addDays, NOW, at, fmtDue } from "../../lib/format";
import { addActivity, addTask, toast, useStore } from "../../lib/store";

type Mode = "note" | "task" | "ai";

const SAMPLE_NOTE =
  "Møte med Ingrid og Per. De vil søke Vekstprogrammet før fristen 1. des, men budsjettet er ikke klart – trenger hjelp med likviditetsplan. " +
  "Per spurte om lab-tilgang hos universitetet. Jeg lovet å sende mal for samarbeidsavtale i morgen. Følge opp etter frokostmøtet.";

const PREPARED: TaskSuggestion[] = [
  { title: "Sende mal for samarbeidsavtale til Ingrid Haugland", dueInDays: 1 },
  { title: "Gå gjennom likviditetsplan og budsjett med Havbris", dueInDays: 7 },
  { title: "Avklare lab-tilgang hos universitetet for Per Hjelle", dueInDays: 5 },
  { title: "Følge opp Havbris etter frokostmøtet", dueInDays: 2 },
];

export function Composer({ orgId }: { orgId: string }) {
  const lang = useStore((s) => s.lang);
  const [mode, setMode] = useState<Mode>("ai");
  const [text, setText] = useState(orgId === "o1" ? SAMPLE_NOTE : "");
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<(TaskSuggestion & { on: boolean })[] | null>(null);
  const [source, setSource] = useState<AiSource | null>(null);

  const run = async () => {
    setBusy(true);
    setSuggestions(null);
    const { tasks, source } = await notesToTasks(text, PREPARED);
    setSuggestions(tasks.map((t) => ({ ...t, on: true })));
    setSource(source);
    setBusy(false);
  };

  const accept = () => {
    const chosen = (suggestions ?? []).filter((s) => s.on);
    chosen.forEach((s, i) => window.setTimeout(() => addTask({ title: s.title, due: at(s.dueInDays ?? 3, 16), orgId, fromAi: true }), i * 140));
    addNote(orgId, "Møtenotat", text);
    addActivity({ type: "ai", at: new Date(), orgId, actorId: ME, title: `${chosen.length} oppgaver fra KI-forslag godkjent`, meta: "Notatet er lagret i tidslinjen" });
    toast({ title: `${chosen.length} oppgaver lagt til`, body: "Synlige under «Mine oppgaver»", tone: "success" });
    setSuggestions(null);
    setText("");
  };

  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-raised">
      <div className="mb-2 flex flex-wrap gap-1">
        {(
          [
            ["note", "Notat", <NotebookPen key="n" size={14} />],
            ["task", "Oppgave", <SquareCheck key="t" size={14} />],
            ["ai", "KI: notat → oppgaver", <Sparkles key="a" size={14} />],
          ] as const
        ).map(([m, label, icon]) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={`relative isolate inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] ${mode === m ? "font-medium" : "text-muted-foreground hover:text-foreground"}`}>
            {mode === m && <motion.span layoutId={`composer-${orgId}`} className="absolute inset-0 -z-10 rounded-lg bg-secondary" transition={{ type: "spring", stiffness: 520, damping: 38 }} />}
            {icon}
            {label}
          </button>
        ))}
      </div>
      {mode === "task" ? (
        <TaskForm orgId={orgId} />
      ) : (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={mode === "ai" ? 4 : 3}
            placeholder={mode === "ai" ? "Lim inn et uformelt møtenotat …" : "Skriv et notat …"}
            className={`${inputClass} h-auto py-2 leading-relaxed`}
            aria-label="Notat"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {mode === "ai" ? (
              <>
                <p className="min-w-0 flex-1 text-xs text-muted-foreground">KI foreslår, du bestemmer. Ingenting lagres før du godkjenner.</p>
                <Button variant="primary" size="sm" disabled={!text.trim() || busy} onClick={run} icon={busy ? <Loader size={14} className="animate-spin" /> : <Sparkles size={14} />}>
                  {busy ? "Leser notatet …" : "Lag oppgaver"}
                </Button>
              </>
            ) : (
              <>
                <span className="flex-1" />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!text.trim()}
                  onClick={() => {
                    addNote(orgId, "Notat", text);
                    setText("");
                  }}
                >
                  Lagre notat
                </Button>
              </>
            )}
          </div>
        </>
      )}
      <AnimatePresence>
        {mode === "ai" && suggestions && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mt-3 rounded-lg border border-info/30 bg-info-subtle/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-info-subtle-foreground">
                <Sparkles size={13} /> KI-forslag {source === "live" ? "· generert nå" : "· eksempel"} — kontroller før du lagrer
              </p>
              <motion.ul initial="initial" animate="animate" variants={{ animate: { transition: { staggerChildren: 0.09 } } }} className="flex flex-col gap-1.5">
                {suggestions.map((s, i) => (
                  <motion.li key={i} variants={{ initial: { opacity: 0, x: -10 }, animate: { opacity: 1, x: 0 } }}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 hover:bg-background/60">
                      <input
                        type="checkbox"
                        checked={s.on}
                        onChange={() => setSuggestions((cur) => cur!.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}
                        className="mt-0.5 size-4 accent-[var(--primary)]"
                      />
                      <span className="min-w-0 flex-1 text-sm">{s.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{fmtDue(addDays(NOW, s.dueInDays ?? 3), lang)}</span>
                    </label>
                  </motion.li>
                ))}
              </motion.ul>
              <div className="mt-2 flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setSuggestions(null)}>
                  Forkast
                </Button>
                <Button size="sm" variant="primary" icon={<Check size={14} />} onClick={accept}>
                  Legg til {suggestions.filter((s) => s.on).length} oppgaver
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TaskForm({ orgId }: { orgId: string }) {
  const [title, setTitle] = useState("");
  const [days, setDays] = useState(1);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        addTask({ title, due: at(days, 16), orgId });
        toast({ title: "Oppgave lagt til", body: title, tone: "success" });
        setTitle("");
      }}
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Hva skal gjøres?" className={`${inputClass} min-w-48 flex-1`} aria-label="Oppgave" />
      <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm" aria-label="Frist">
        <option value={0}>I dag</option>
        <option value={1}>I morgen</option>
        <option value={7}>Om en uke</option>
      </select>
      <Button type="submit" variant="primary" size="md">
        Legg til
      </Button>
    </form>
  );
}
