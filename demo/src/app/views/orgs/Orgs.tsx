// Organisations (design-system §4.3, §8): view tabs, search and facet chips in one sticky toolbar, a real table with a
// row-by-row keyboard model (J/K, ↵ peek, O open, X select), a selection bar and the peek on the right edge.
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, Download, MoreHorizontal, Plus, Search, UserRoundCog, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "../../../components/float";
import { Avatar, Button, Checkbox, Chip, DotLabel, IconButton, Kbd, Tabs } from "../../../components/ui";
import { TAG_HUES } from "../../../data/catalog";
import type { Org, Phase } from "../../../data/types";
import { useL } from "../../../i18n/l";
import { dayDiff, fmtOrgnr, fmtWhen } from "../../../lib/format";
import { getState, go, openSheet, setListNav, toast, useStore } from "../../../lib/store";
import { assignOwner, myId } from "../../../lib/work";
import { isTyping } from "../../keys";
import { PageHeader } from "../../chrome";
import { type Facet, FacetMenu } from "./filters";

export const PHASES: Phase[] = ["Idé", "Oppstart", "Vekst", "Etablert"];
export const PHASE_TONE: Record<Phase, number> = { Idé: 1, Oppstart: 2, Vekst: 4, Etablert: 5 };

type View = "all" | "mine" | "recent" | "aquaGrowth" | "quiet";
type SortKey = "name" | "phase" | "kommune" | "last";

const collator = new Intl.Collator("nb", { numeric: true });

export function Orgs() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const orgs = useStore((s) => s.db.orgs);
  const staff = useStore((s) => s.db.staff);
  const flashMap = useStore((s) => s.flash);
  const density = useStore((s) => s.density);
  const route = useStore((s) => s.route);
  const peek = useStore((s) => (s.sheet?.kind === "org" ? s.sheet.id : null));
  const [view, setView] = useState<View>((route.tab as View) ?? "all");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<string, string[]>>({ phase: [], kommune: [], tags: [], owner: [] });
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "last", dir: -1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const me = myId();

  const base = useMemo(
    () =>
      orgs.filter((o) =>
        view === "mine" ? o.ownerId === me : view === "recent" ? dayDiff(o.lastActivity) >= -7 : view === "aquaGrowth" ? o.tags.includes("Havbruk") && o.phase === "Vekst" : view === "quiet" ? dayDiff(o.lastActivity) < -30 : true,
      ),
    [orgs, view, me],
  );

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/\s/g, "");
    const f = filters;
    const out = base.filter(
      (o) =>
        (!f.phase!.length || f.phase!.includes(o.phase)) &&
        (!f.kommune!.length || f.kommune!.includes(o.kommune)) &&
        (!f.tags!.length || o.tags.some((t) => f.tags!.includes(t))) &&
        (!f.owner!.length || f.owner!.includes(o.ownerId)) &&
        (!term || o.name.toLowerCase().replace(/\s/g, "").includes(term) || o.orgnr.includes(term) || o.kommune.toLowerCase().includes(term)),
    );
    const cmp: Record<SortKey, (a: Org, b: Org) => number> = {
      name: (a, b) => collator.compare(a.name, b.name),
      phase: (a, b) => PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase),
      kommune: (a, b) => collator.compare(a.kommune, b.kommune),
      last: (a, b) => a.lastActivity.getTime() - b.lastActivity.getTime(),
    };
    return [...out].sort((a, b) => cmp[sort.key](a, b) * sort.dir);
  }, [base, q, filters, sort]);

  useEffect(() => setListNav(rows.map((r) => r.id)), [rows]);
  useEffect(() => setFocus((i) => Math.min(i, Math.max(0, rows.length - 1))), [rows.length]);

  const facets: Facet[] = useMemo(() => {
    const count = (fn: (o: Org) => string[]) => {
      const m = new Map<string, number>();
      for (const o of base) for (const v of fn(o)) m.set(v, (m.get(v) ?? 0) + 1);
      return m;
    };
    const phase = count((o) => [o.phase]);
    const kommune = count((o) => [o.kommune]);
    const tags = count((o) => o.tags);
    const owner = count((o) => [o.ownerId]);
    return [
      { key: "phase", label: l("Fase", "Phase"), options: PHASES.filter((p) => phase.has(p)).map((p) => ({ value: p, label: p, count: phase.get(p)! })) },
      { key: "kommune", label: l("Kommune", "Municipality"), options: [...kommune].sort((a, b) => b[1] - a[1]).map(([v, n]) => ({ value: v, label: v, count: n })) },
      { key: "tags", label: l("Bransje", "Industry"), options: [...tags].sort((a, b) => b[1] - a[1]).map(([v, n]) => ({ value: v, label: v, count: n })) },
      { key: "owner", label: l("Eier", "Owner"), options: [...owner].sort((a, b) => b[1] - a[1]).map(([v, n]) => ({ value: v, label: staff.find((s) => s.id === v)?.name ?? v, count: n })) },
    ];
  }, [base, staff, l]);

  const toggleFilter = (key: string, value: string) =>
    setFilters((f) => {
      const cur = f[key] ?? [];
      return { ...f, [key]: cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value] };
    });
  const anyFilter = q || Object.values(filters).some((v) => v.length);
  const clear = () => (setQ(""), setFilters({ phase: [], kommune: [], tags: [], owner: [] }));

  const toggleSel = (id: string) => setSelected((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  const allOn = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const focusRow = (i: number) => {
    const idx = Math.max(0, Math.min(rows.length - 1, i));
    setFocus(idx);
    const tr = bodyRef.current?.querySelectorAll<HTMLTableRowElement>("tr")[idx];
    tr?.focus({ preventScroll: true });
    tr?.scrollIntoView({ block: "nearest" });
    if (getState().sheet?.kind === "org") openSheet({ kind: "org", id: rows[idx]!.id });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || getState().palette || getState().help || getState().view !== "demo") return;
      const sheet = getState().sheet;
      const k = e.key;
      if (k === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (k === "j" || k === "ArrowDown") {
        e.preventDefault();
        focusRow(focus + 1);
      } else if (k === "k" || k === "ArrowUp") {
        e.preventDefault();
        focusRow(focus - 1);
      } else if (k === "Enter" && rows[focus] && !(e.target as HTMLElement).closest("button,a")) {
        e.preventDefault();
        openSheet({ kind: "org", id: rows[focus]!.id });
      } else if (k === "o" && rows[focus]) {
        go({ page: "org", id: rows[focus]!.id });
      } else if (k === "x" && rows[focus]) {
        toggleSel(rows[focus]!.id);
      } else if (k === "Escape" && !sheet && selected.size) {
        setSelected(new Set());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const rowH = density === "compact" ? "h-8" : "h-10";
  const Th = ({ k, children, className = "" }: { k?: SortKey; children: React.ReactNode; className?: string }) => (
    <th scope="col" aria-sort={k && sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : undefined} className={`h-9 px-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground ${className}`}>
      {k ? (
        <button type="button" onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? ((-s.dir) as 1 | -1) : k === "last" ? -1 : 1 }))} className="focus-ring inline-flex items-center gap-1 rounded hover:text-foreground">
          {children}
          {sort.key === k && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      ) : (
        children
      )}
    </th>
  );

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        title={l("Organisasjoner", "Organisations")}
        meta={<span className="text-sm text-muted-foreground tnum">{orgs.length}</span>}
        actions={
          <>
            <Button size="sm" icon={<Download size={15} />} onClick={() => toast({ title: l(`Eksport startet: ${rows.length} organisasjoner`, `Export started: ${rows.length} organisations`), body: l("Excel-fil med kolonnene i denne visningen", "Excel file with the columns of this view"), tone: "info" })}>
              {l("Eksporter", "Export")}
            </Button>
            <Button size="sm" variant="primary" icon={<Plus size={15} />} onClick={() => openSheet({ kind: "neworg" })}>
              {l("Ny organisasjon", "New organisation")}
            </Button>
          </>
        }
        className="pb-0"
      />

      <div className="sticky top-0 z-20 border-b border-border bg-background/95 px-5 backdrop-blur lg:px-8">
        <Tabs
          id="org-views"
          value={view}
          onChange={(v) => (setView(v), setSelected(new Set()))}
          className="border-b-0"
          items={[
            { value: "all", label: l("Alle", "All") },
            { value: "mine", label: l("Mine", "Mine") },
            { value: "recent", label: l("Nylig endret", "Recently changed") },
            { value: "aquaGrowth", label: l("Havbruk i vekst", "Aquaculture, growth") },
            { value: "quiet", label: l("Uten aktivitet 30 dager", "No activity 30 days") },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 border-t border-border py-2">
          <div className="relative w-full sm:w-64">
            <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
            <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (setQ(""), e.currentTarget.blur())} placeholder={l("Navn, org.nr. eller kommune", "Name, org. no. or municipality")} aria-label={l("Søk i listen", "Search the list")} className="h-8 w-full rounded-md border border-input bg-control-fill pr-8 pl-8 text-[13px] placeholder:text-muted-foreground focus-visible:border-ring" />
            <Kbd className="absolute top-1/2 right-2 -translate-y-1/2">/</Kbd>
          </div>
          {facets.map((f) => (
            <FacetMenu key={f.key} facet={f} selected={filters[f.key] ?? []} onToggle={(v) => toggleFilter(f.key, v)} />
          ))}
          {anyFilter && (
            <Button size="sm" variant="ghost" onClick={clear}>
              {l("Nullstill filtre", "Clear filters")}
            </Button>
          )}
          <span role="status" className="ml-auto text-[13px] text-muted-foreground tnum">
            {rows.length} {l("treff", "results")}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto px-2 lg:px-4">
        <table className="w-full min-w-[860px] border-separate border-spacing-0 text-sm">
          <caption className="sr-only">{l("Organisasjoner", "Organisations")}</caption>
          <thead>
            <tr>
              <th scope="col" className="h-9 w-10 pl-3">
                <Checkbox checked={allOn} indeterminate={!allOn && selected.size > 0} onChange={() => setSelected(allOn ? new Set() : new Set(rows.map((r) => r.id)))} label={l("Velg alle", "Select all")} />
              </th>
              <Th k="name">{l("Navn", "Name")}</Th>
              <Th k="phase" className="w-28">
                {l("Fase", "Phase")}
              </Th>
              <Th k="kommune" className="w-28">
                {l("Kommune", "Municipality")}
              </Th>
              <Th>{l("Bransje", "Industry")}</Th>
              <Th className="w-36">{l("Eier", "Owner")}</Th>
              <Th k="last" className="w-32 text-right">
                {l("Siste aktivitet", "Last activity")}
              </Th>
              <th className="w-10" aria-label={l("Handlinger", "Actions")} />
            </tr>
          </thead>
          <tbody ref={bodyRef}>
            {rows.map((o, i) => {
              const owner = staff.find((s) => s.id === o.ownerId)!;
              const on = selected.has(o.id);
              const fresh = flashMap[o.id] && Date.now() - flashMap[o.id]! < 2000;
              const peeked = peek === o.id;
              return (
                <tr
                  key={o.id}
                  tabIndex={i === focus ? 0 : -1}
                  onFocus={() => setFocus(i)}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button,a")) return;
                    setFocus(i);
                    // Below 1024 px the peek would cover the list, so the full page opens instead (design-system §4.3).
                    if (matchMedia("(min-width: 1024px)").matches) openSheet({ kind: "org", id: o.id });
                    else go({ page: "org", id: o.id });
                  }}
                  aria-selected={on}
                  className={`group focus-ring-inset cursor-default [&>td]:border-b [&>td]:border-border ${on || peeked ? "bg-selected" : "hover:bg-accent/50"} ${fresh ? "flash" : ""}`}
                >
                  <td className={`${rowH} w-10 pl-3`}>
                    <Checkbox checked={on} onChange={() => toggleSel(o.id)} label={l(`Velg ${o.name}`, `Select ${o.name}`)} />
                  </td>
                  <td className={`${rowH} px-3`}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={o.name} id={o.id} size={density === "compact" ? 20 : 24} square />
                      <button type="button" onClick={() => go({ page: "org", id: o.id })} className="focus-ring truncate rounded font-medium hover:underline">
                        {o.name}
                      </button>
                      <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums slashed-zero 2xl:inline">{fmtOrgnr(o.orgnr)}</span>
                    </span>
                  </td>
                  <td className={`${rowH} px-3 text-[13px]`}>
                    <DotLabel label={o.phase} tone={PHASE_TONE[o.phase]} />
                  </td>
                  <td className={`${rowH} px-3 text-[13px]`}>{o.kommune}</td>
                  <td className={`${rowH} px-3`}>
                    <span className="flex gap-1">
                      {o.tags.map((t) => (
                        <Chip key={t} label={t} tone={TAG_HUES[t] ?? 1} />
                      ))}
                    </span>
                  </td>
                  <td className={`${rowH} px-3`}>
                    <span className="flex items-center gap-2 text-[13px]">
                      <Avatar name={owner.name} id={owner.id} size={20} />
                      <span className="truncate">{owner.name}</span>
                    </span>
                  </td>
                  <td className={`${rowH} px-3 text-right text-[13px] text-muted-foreground tnum`}>{fmtWhen(o.lastActivity, lang)}</td>
                  <td className={`${rowH} pr-2`}>
                    <Menu
                      label={l(`Handlinger for ${o.name}`, `Actions for ${o.name}`)}
                      placement="bottom-end"
                      trigger={(p) => (
                        <IconButton {...p} label={l(`Handlinger for ${o.name}`, `Actions for ${o.name}`)} size="sm" className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100">
                          <MoreHorizontal size={16} />
                        </IconButton>
                      )}
                    >
                      <MenuItem onSelect={() => go({ page: "org", id: o.id })} kbd="O">
                        {l("Åpne", "Open")}
                      </MenuItem>
                      <MenuItem onSelect={() => openSheet({ kind: "org", id: o.id })} kbd="↵">
                        {l("Forhåndsvis", "Preview")}
                      </MenuItem>
                      <MenuItem onSelect={() => openSheet({ kind: "email", orgId: o.id })}>{l("Send e-post fra mal", "Send email from template")}</MenuItem>
                      <MenuSeparator />
                      <MenuLabel>{l("Tildel eier", "Assign owner")}</MenuLabel>
                      {staff
                        .filter((s) => s.role === "Rådgiver" || s.role === "Administrator")
                        .slice(0, 5)
                        .map((s) => (
                          <MenuItem key={s.id} checked={o.ownerId === s.id} onSelect={() => assignOwner([o.id], s.id)}>
                            {s.name}
                          </MenuItem>
                        ))}
                    </Menu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <p className="text-sm font-medium">{l("Ingen treff for disse filtrene", "No results for these filters")}</p>
            <Button size="sm" onClick={clear}>
              {l("Nullstill filtre", "Clear filters")}
            </Button>
          </div>
        )}
        <p className="px-3 py-3 text-xs text-muted-foreground tnum">
          1–{rows.length} {l("av", "of")} {rows.length} · {l("Tips: J og K flytter, ↵ forhåndsviser, O åpner", "Tip: J and K move, ↵ previews, O opens")}
        </p>
      </div>

      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 40 }} className="sticky bottom-16 z-30 mx-auto mb-2 flex w-fit items-center gap-1 rounded-xl border border-border bg-popover p-1.5 pl-3 shadow-overlay">
            <span className="mr-2 text-[13px] font-medium tnum">
              {selected.size} {l("valgt", "selected")}
            </span>
            <Menu
              label={l("Tildel eier", "Assign owner")}
              placement="top-start"
              trigger={(p) => (
                <Button {...p} size="sm" variant="ghost" icon={<UserRoundCog size={15} />}>
                  {l("Tildel eier", "Assign owner")}
                </Button>
              )}
            >
              {staff
                .filter((s) => s.role === "Rådgiver" || s.role === "Administrator")
                .map((s) => (
                  <MenuItem key={s.id} onSelect={() => (assignOwner([...selected], s.id), setSelected(new Set()))}>
                    {s.name}
                  </MenuItem>
                ))}
            </Menu>
            <Button size="sm" variant="ghost" onClick={() => (toast({ title: l(`${selected.size} lagt til i listen «Partnermiddag 2026»`, `${selected.size} added to the list «Partner dinner 2026»`), tone: "success" }), setSelected(new Set()))}>
              {l("Legg til i liste", "Add to list")}
            </Button>
            <Button size="sm" variant="ghost" icon={<Download size={15} />} onClick={() => toast({ title: l(`Eksport startet: ${selected.size} organisasjoner`, `Export started: ${selected.size} organisations`), tone: "info" })}>
              {l("Eksporter", "Export")}
            </Button>
            <IconButton label={l("Fjern valget (Esc)", "Clear selection (Esc)")} size="sm" onClick={() => setSelected(new Set())}>
              <X size={15} />
            </IconButton>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
