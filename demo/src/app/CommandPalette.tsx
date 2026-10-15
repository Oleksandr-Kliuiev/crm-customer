// ⌘K palette (design-system §3.3): context actions for the open record, recently opened, records with a context line
// and the match highlighted, jumps and create. → on a record lists its actions without opening it.
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Building2, CalendarDays, ClipboardList, CornerDownLeft, FileText, House, ListChecks, Mail, NotebookPen, Plus, Search, Signature, SquareKanban, UserRound } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Kbd } from "../components/ui";
import { useL } from "../i18n/l";
import { fullName } from "../lib/actions";
import { fmtDate, fmtOrgnr } from "../lib/format";
import { go, openSheet, setPalette, useStore } from "../lib/store";

interface Hit {
  id: string;
  group: string;
  icon: ReactNode;
  label: string;
  context?: string;
  orgId?: string;
  run: () => void;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, "");

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-warning-subtle px-px text-warning-subtle-foreground">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

export function CommandPalette() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const open = useStore((s) => s.palette);
  const db = useStore((s) => s.db);
  const route = useStore((s) => s.route);
  const recent = useStore((s) => s.recent);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [actionsFor, setActionsFor] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setIndex(0);
      setActionsFor(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const orgActions = (orgId: string): Hit[] => {
    const org = db.orgs.find((o) => o.id === orgId);
    const person = db.persons.find((p) => p.orgId === orgId);
    const group = org?.name ?? "";
    return [
      { id: `${orgId}-note`, group, icon: <NotebookPen size={16} />, label: l("Logg notat", "Log note"), run: () => go({ page: "org", id: orgId }) },
      { id: `${orgId}-mail`, group, icon: <Mail size={16} />, label: l("Send e-post fra mal", "Send email from template"), run: () => (go({ page: "org", id: orgId }), requestAnimationFrame(() => openSheet({ kind: "email", orgId, personId: person?.id }))) },
      { id: `${orgId}-sign`, group, icon: <Signature size={16} />, label: l("Send til signering", "Send for signing"), run: () => (go({ page: "org", id: orgId }), requestAnimationFrame(() => openSheet({ kind: "sign", orgId }))) },
      { id: `${orgId}-open`, group, icon: <Building2 size={16} />, label: l("Åpne kortet", "Open the record"), run: () => go({ page: "org", id: orgId }) },
    ];
  };

  const hits = useMemo<Hit[]>(() => {
    if (actionsFor) return orgActions(actionsFor);
    const term = norm(q);
    const goTo: Hit[] = [
      { id: "go-today", group: l("Gå til", "Go to"), icon: <House size={16} />, label: l("I dag", "Today"), context: "G I", run: () => go({ page: "today" }) },
      { id: "go-apps", group: l("Gå til", "Go to"), icon: <SquareKanban size={16} />, label: l("Søknader", "Applications"), context: "G S", run: () => go({ page: "apps" }) },
      { id: "go-events", group: l("Gå til", "Go to"), icon: <CalendarDays size={16} />, label: l("Arrangementer", "Events"), context: "G A", run: () => go({ page: "events" }) },
      { id: "go-tasks", group: l("Gå til", "Go to"), icon: <ListChecks size={16} />, label: l("Oppgaver", "Tasks"), context: "G T", run: () => go({ page: "tasks" }) },
      { id: "go-forms", group: l("Gå til", "Go to"), icon: <ClipboardList size={16} />, label: l("Skjema og innsendinger", "Forms and submissions"), run: () => go({ page: "forms" }) },
    ];
    const create: Hit[] = [
      { id: "new-org", group: l("Opprett", "Create"), icon: <Plus size={16} />, label: l("Ny organisasjon fra Enhetsregisteret", "New organisation from the register"), run: () => openSheet({ kind: "neworg" }) },
      { id: "new-task", group: l("Opprett", "Create"), icon: <Plus size={16} />, label: l("Ny oppgave", "New task"), run: () => go({ page: "tasks", tab: "new" }) },
      { id: "new-mail", group: l("Opprett", "Create"), icon: <Plus size={16} />, label: l("Ny utsendelse", "New campaign"), run: () => go({ page: "email", tab: "compose" }) },
    ];
    if (!term) {
      const context = route.page === "org" && route.id ? orgActions(route.id).slice(0, 3).map((h) => ({ ...h, group: l("Kontekst", "Context") })) : [];
      const rec: Hit[] = recent.slice(0, 5).flatMap((r) => {
        if (r.page === "org") {
          const o = db.orgs.find((x) => x.id === r.id);
          return o ? [{ id: `r-${o.id}`, group: l("Nylig åpnet", "Recently opened"), icon: <Building2 size={16} />, label: o.name, context: `${fmtOrgnr(o.orgnr)} · ${o.kommune}`, orgId: o.id, run: () => go({ page: "org", id: o.id }) }] : [];
        }
        const e = db.events.find((x) => x.id === r.id);
        return e ? [{ id: `r-${e.id}`, group: l("Nylig åpnet", "Recently opened"), icon: <CalendarDays size={16} />, label: e.title, context: `${fmtDate(e.start, lang)} · ${e.place}`, run: () => go({ page: "event", id: e.id }) }] : [];
      });
      return [...context, ...rec, ...goTo, ...create];
    }
    const orgs: Hit[] = db.orgs
      .filter((o) => norm(o.name).includes(term) || o.orgnr.includes(term) || norm(o.kommune).includes(term))
      .slice(0, 5)
      .map((o) => ({ id: o.id, group: l("Organisasjoner", "Organisations"), icon: <Building2 size={16} />, label: o.name, context: `${fmtOrgnr(o.orgnr)} · ${o.kommune} · ${o.phase}`, orgId: o.id, run: () => go({ page: "org", id: o.id }) }));
    const people: Hit[] = db.persons
      .filter((p) => norm(`${p.first}${p.last}`).includes(term) || norm(p.email).includes(term))
      .slice(0, 4)
      .map((p) => {
        const org = db.orgs.find((o) => o.id === p.orgId);
        return { id: p.id, group: l("Personer", "People"), icon: <UserRound size={16} />, label: fullName(p), context: [org?.name, p.title.toLowerCase(), p.email].filter(Boolean).join(" · "), orgId: org?.id, run: () => go({ page: "org", id: p.orgId ?? "" }) };
      });
    const apps: Hit[] = db.applications
      .filter((a) => norm(a.caseNo).includes(term) || norm(a.title).includes(term))
      .slice(0, 4)
      .map((a) => ({ id: a.id, group: l("Søknader", "Applications"), icon: <FileText size={16} />, label: `${a.caseNo} · ${a.title}`, context: db.orgs.find((o) => o.id === a.orgId)?.name, run: () => (go({ page: "apps" }), requestAnimationFrame(() => openSheet({ kind: "app", id: a.id }))) }));
    return [...orgs, ...people, ...apps, ...[...goTo, ...create].filter((a) => norm(a.label).includes(term))];
  }, [q, db, actionsFor, route, recent, lang, l]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const runHit = (h: Hit | undefined) => {
    if (!h) return;
    setPalette(false);
    h.run();
  };

  const actionOrg = actionsFor ? db.orgs.find((o) => o.id === actionsFor) : undefined;

  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label={l("Søk og kommandoer", "Search and commands")}>
          <motion.div className="absolute inset-0 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPalette(false)} />
          <motion.div
            className="relative flex w-full max-w-[600px] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay"
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
            transition={{ type: "spring", stiffness: 520, damping: 38 }}
          >
            <div className="flex items-center gap-2 border-b border-border px-4">
              {actionOrg ? (
                <button type="button" onClick={() => (setActionsFor(null), setIndex(0))} className="focus-ring inline-flex h-6 items-center gap-1 rounded-md bg-secondary px-1.5 text-xs" aria-label={l("Tilbake", "Back")}>
                  <ArrowLeft size={12} /> {actionOrg.name}
                </button>
              ) : (
                <Search size={17} className="text-muted-foreground" />
              )}
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => (setQ(e.target.value), setIndex(0))}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setIndex((i) => Math.min(i + 1, hits.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setIndex((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    runHit(hits[index]);
                  } else if (e.key === "ArrowRight" && !actionsFor && hits[index]?.orgId && e.currentTarget.selectionStart === q.length) {
                    e.preventDefault();
                    setActionsFor(hits[index]!.orgId!);
                    setIndex(0);
                  } else if ((e.key === "ArrowLeft" && actionsFor && !q) || (e.key === "Backspace" && actionsFor && !q)) {
                    e.preventDefault();
                    setActionsFor(null);
                    setIndex(0);
                  } else if (e.key === "Escape") {
                    setPalette(false);
                  }
                }}
                placeholder={actionOrg ? l("Velg en handling …", "Choose an action …") : l("Navn, org.nr., saksnummer eller handling …", "Name, org. no., case number or action …")}
                aria-label={l("Søk", "Search")}
                aria-activedescendant={hits[index] ? `hit-${hits[index]!.id}` : undefined}
                className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
              />
              <Kbd>Esc</Kbd>
            </div>
            <ul ref={listRef} className="panel-scroll max-h-[min(440px,56vh)] overflow-y-auto p-1.5" role="listbox" aria-label={l("Treff", "Results")}>
              {hits.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted-foreground">{l(`Ingen treff på «${q}»`, `No results for «${q}»`)}</li>}
              {hits.map((h, i) => (
                <li key={h.id} role="option" id={`hit-${h.id}`} aria-selected={i === index} data-index={i}>
                  {(i === 0 || hits[i - 1]!.group !== h.group) && <p className="px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground">{h.group}</p>}
                  <button type="button" tabIndex={-1} onMouseMove={() => setIndex(i)} onClick={() => runHit(h)} className={`relative flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left ${i === index ? "bg-accent outline-2 outline-ring [outline-offset:-2px]" : ""}`}>
                    <span className="text-muted-foreground">{h.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        <Highlight text={h.label} q={q} />
                      </span>
                      {h.context && <span className="block truncate text-xs text-muted-foreground">{h.context}</span>}
                    </span>
                    {i === index && (h.orgId && !actionsFor ? <span className="flex items-center gap-1 text-[11px] text-muted-foreground">{l("handlinger", "actions")} <Kbd>→</Kbd></span> : <CornerDownLeft size={14} className="text-muted-foreground" />)}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-4 border-t border-border bg-sunken/60 px-4 py-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> {l("velg", "select")}
              </span>
              <span className="flex items-center gap-1">
                <Kbd>↵</Kbd> {l("åpne", "open")}
              </span>
              <span className="flex items-center gap-1">
                <Kbd>→</Kbd> {l("handlinger", "actions")}
              </span>
              <span className="ml-auto" role="status">
                {hits.length} {l("treff", "results")}
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

