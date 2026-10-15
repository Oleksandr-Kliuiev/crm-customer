// ⌘K palette (design-system §3.3): records with a context line, jumps and create actions, keyboard first.
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Building, CalendarDays, CornerDownLeft, FileText, Mail, Plus, Search, SquareKanban, UserRound } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { fmtOrgnr } from "../lib/format";
import { go, openSheet, setPalette, useStore } from "../lib/store";
import { Kbd } from "../components/ui";

interface Hit {
  id: string;
  group: string;
  icon: ReactNode;
  label: string;
  context?: string;
  run: () => void;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\s+/g, "");

export function CommandPalette({ shortcut = true }: { shortcut?: boolean }) {
  const open = useStore((s) => s.palette);
  const db = useStore((s) => s.db);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, shortcut]);

  useEffect(() => {
    if (open) {
      setQ("");
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const hits = useMemo<Hit[]>(() => {
    const term = norm(q);
    const actions: Hit[] = [
      { id: "new-org", group: "Opprett", icon: <Plus size={16} />, label: "Ny organisasjon fra Enhetsregisteret", run: () => openSheet({ kind: "neworg" }) },
      { id: "go-apps", group: "Gå til", icon: <SquareKanban size={16} />, label: "Søknader: Vekstprogrammet vår 2027", run: () => go({ page: "apps" }) },
      { id: "go-events", group: "Gå til", icon: <CalendarDays size={16} />, label: "Arrangementer", run: () => go({ page: "events" }) },
      { id: "go-forms", group: "Gå til", icon: <FileText size={16} />, label: "Skjema og innsendinger", run: () => go({ page: "forms" }) },
      { id: "go-email", group: "Gå til", icon: <Mail size={16} />, label: "E-post og utsendelser", run: () => go({ page: "email" }) },
    ];
    if (!term) return actions;
    const orgs: Hit[] = db.orgs
      .filter((o) => norm(o.name).includes(term) || o.orgnr.includes(term) || norm(o.kommune).includes(term))
      .slice(0, 5)
      .map((o) => ({ id: o.id, group: "Organisasjoner", icon: <Building size={16} />, label: o.name, context: `${fmtOrgnr(o.orgnr)} · ${o.kommune} · ${o.phase}`, run: () => go({ page: "org", id: o.id }) }));
    const people: Hit[] = db.persons
      .filter((p) => norm(`${p.first}${p.last}`).includes(term) || norm(p.email).includes(term))
      .slice(0, 4)
      .map((p) => {
        const org = db.orgs.find((o) => o.id === p.orgId);
        return { id: p.id, group: "Personer", icon: <UserRound size={16} />, label: `${p.first} ${p.last}`, context: `${p.title}${org ? ` · ${org.name}` : ""}`, run: () => go({ page: "org", id: p.orgId ?? "" }) };
      });
    const apps: Hit[] = db.applications
      .filter((a) => norm(a.caseNo).includes(term) || norm(a.title).includes(term))
      .slice(0, 4)
      .map((a) => ({ id: a.id, group: "Søknader", icon: <SquareKanban size={16} />, label: `${a.caseNo} · ${a.title}`, context: db.orgs.find((o) => o.id === a.orgId)?.name, run: () => openSheet({ kind: "app", id: a.id }) }));
    return [...orgs, ...people, ...apps, ...actions.filter((a) => norm(a.label).includes(term))];
  }, [q, db]);

  const runHit = (h: Hit | undefined) => {
    if (!h) return;
    setPalette(false);
    h.run();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Søk">
          <motion.div className="fixed inset-0 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPalette(false)} />
          <motion.div
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-overlay"
            initial={{ opacity: 0, scale: 0.95, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
          >
            <div className="flex items-center gap-2 border-b border-border px-4">
              <Search size={17} className="text-muted-foreground" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setIndex((i) => Math.min(i + 1, hits.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setIndex((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter") {
                    runHit(hits[index]);
                  } else if (e.key === "Escape") {
                    setPalette(false);
                  }
                }}
                placeholder="Skriv navn, org.nr., saksnummer eller handling …"
                className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
                aria-label="Søk"
              />
              <Kbd>Esc</Kbd>
            </div>
            <ul className="scrollbar-thin max-h-[52vh] overflow-y-auto p-2" role="listbox">
              {hits.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Ingen treff på «{q}»</li>}
              {hits.map((h, i) => (
                <li key={h.id} role="option" aria-selected={i === index}>
                  {(i === 0 || hits[i - 1]!.group !== h.group) && <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{h.group}</p>}
                  <button
                    type="button"
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => runHit(h)}
                    className="relative isolate flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left"
                  >
                    {i === index && <motion.span layoutId="palette-hl" className="absolute inset-0 -z-10 rounded-lg bg-accent" transition={{ type: "spring", stiffness: 600, damping: 42 }} />}
                    <span className="text-muted-foreground">{h.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{h.label}</span>
                      {h.context && <span className="block truncate text-xs text-muted-foreground">{h.context}</span>}
                    </span>
                    {i === index ? <CornerDownLeft size={14} className="text-muted-foreground" /> : <ArrowRight size={14} className="text-transparent" />}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
