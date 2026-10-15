// Tasks grouped by due date, and the people register with consent at a glance.
import { AnimatePresence } from "motion/react";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Badge, Card, inputClass } from "../../components/ui";
import { ME } from "../../data/seed";
import { dayDiff } from "../../lib/format";
import { go, useStore } from "../../lib/store";
import { TaskRow } from "./Today";

export function Tasks() {
  const tasks = useStore((s) => s.db.tasks);
  const mine = tasks.filter((t) => t.assigneeId === ME);
  const groups: [string, typeof mine][] = [
    ["Over frist", mine.filter((t) => !t.done && dayDiff(t.due) < 0)],
    ["I dag", mine.filter((t) => !t.done && dayDiff(t.due) === 0)],
    ["I morgen", mine.filter((t) => !t.done && dayDiff(t.due) === 1)],
    ["Senere", mine.filter((t) => !t.done && dayDiff(t.due) > 1)],
    ["Fullført", mine.filter((t) => t.done)],
  ];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">Mine oppgaver</h1>
      {groups
        .filter(([, list]) => list.length)
        .map(([label, list]) => (
          <Card key={label} className="p-4">
            <h2 className="mb-1 text-sm font-semibold">
              {label} · {list.length}
            </h2>
            <ul>
              <AnimatePresence initial={false}>
                {list.map((t) => (
                  <TaskRow key={t.id} id={t.id} />
                ))}
              </AnimatePresence>
            </ul>
          </Card>
        ))}
    </div>
  );
}

export function People() {
  const persons = useStore((s) => s.db.persons);
  const orgs = useStore((s) => s.db.orgs);
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const term = q.toLowerCase();
    return persons.filter((p) => !term || `${p.first} ${p.last} ${p.email}`.toLowerCase().includes(term)).slice(0, 40);
  }, [persons, q]);
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold tracking-tight">Personer</h1>
        <div className="relative w-full sm:w-72">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søk i navn eller e-post" className={`${inputClass} pl-9`} aria-label="Søk i personer" />
        </div>
      </div>
      <Card className="overflow-hidden">
        <ul>
          {rows.map((p) => {
            const org = orgs.find((o) => o.id === p.orgId);
            return (
              <li key={p.id} className="border-b border-border last:border-0">
                <button type="button" onClick={() => org && go({ page: "org", id: org.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent/50">
                  <Avatar name={`${p.first} ${p.last}`} hue={(p.first.charCodeAt(0) * 37) % 360} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {p.first} {p.last}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.title}
                      {org ? ` · ${org.name}` : ""}
                    </span>
                  </span>
                  <span className="hidden gap-1 sm:flex">
                    {p.consentNews && <Badge tone="success">Nyhetsbrev</Badge>}
                    {p.consentTracking && <Badge tone="info">Sporing</Badge>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="text-xs text-muted-foreground">Samtykker registreres i skjemaene og vises på hver person. Innsyn, eksport og sletting gjøres fra personens kort.</p>
    </div>
  );
}
