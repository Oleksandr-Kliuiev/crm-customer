// Organisations: server-style filters, saved segments and an export — rows glide into place as the filter changes.
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Download, Plus, Search, Star, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar, Badge, Button, Tag, Ticker, inputClass } from "../../components/ui";
import { KOMMUNER, TAG_HUES } from "../../data/catalog";
import { ME } from "../../data/seed";
import type { Phase } from "../../data/types";
import { useT } from "../../i18n/strings";
import { dayDiff, fmtOrgnr, fmtWhen } from "../../lib/format";
import { go, openSheet, toast, useStore } from "../../lib/store";

const PHASES: Phase[] = ["Idé", "Oppstart", "Vekst", "Etablert"];
const PHASE_TONE: Record<Phase, "neutral" | "info" | "success" | "warning"> = { Idé: "neutral", Oppstart: "warning", Vekst: "info", Etablert: "success" };

type View = "all" | "mine" | "aquaGrowth" | "quiet";
const VIEWS: { id: View; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "mine", label: "Mine" },
  { id: "aquaGrowth", label: "Havbruk i vekst" },
  { id: "quiet", label: "Uten aktivitet 30 dager" },
];

export function Orgs() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const orgs = useStore((s) => s.db.orgs);
  const staff = useStore((s) => s.db.staff);
  const flashMap = useStore((s) => s.flash);
  const [q, setQ] = useState("");
  const [view, setView] = useState<View>("all");
  const [phases, setPhases] = useState<Phase[]>([]);
  const [kommune, setKommune] = useState("");

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/\s/g, "");
    return orgs
      .filter((o) => (view === "mine" ? o.ownerId === ME : true))
      .filter((o) => (view === "aquaGrowth" ? o.tags.includes("Havbruk") && o.phase === "Vekst" : true))
      .filter((o) => (view === "quiet" ? dayDiff(o.lastActivity) < -30 : true))
      .filter((o) => (phases.length ? phases.includes(o.phase) : true))
      .filter((o) => (kommune ? o.kommune === kommune : true))
      .filter((o) => (term ? o.name.toLowerCase().replace(/\s/g, "").includes(term) || o.orgnr.includes(term) || o.kommune.toLowerCase().includes(term) : true))
      .sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime());
  }, [orgs, q, view, phases, kommune]);

  const filtered = q || phases.length || kommune || view !== "all";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("orgs.title")}</h1>
        <span className="rounded-md bg-secondary px-2 py-0.5 text-sm text-muted-foreground tnum">
          <Ticker value={rows.length} lang={lang} /> {t("orgs.count")}
        </span>
        <div className="flex-1" />
        <Button size="sm" icon={<Download size={15} />} onClick={() => toast({ title: `Eksport klar: ${rows.length} organisasjoner`, body: "Excel-fil (XLSX) med valgte kolonner", tone: "success" })}>
          {t("orgs.export")}
        </Button>
        <Button size="sm" variant="primary" icon={<Plus size={15} />} onClick={() => openSheet({ kind: "neworg" })}>
          {t("orgs.new")}
        </Button>
      </header>

      <LayoutGroup>
        <div className="flex flex-wrap items-center gap-1 border-b border-border">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" onClick={() => setView(v.id)} className={`relative px-3 py-2 text-sm ${view === v.id ? "font-medium" : "text-muted-foreground hover:text-foreground"}`}>
              {v.label}
              {view === v.id && <motion.span layoutId="org-view" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
            </button>
          ))}
        </div>
      </LayoutGroup>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("orgs.search")} className={`${inputClass} pl-9`} aria-label={t("orgs.search")} />
        </div>
        {PHASES.map((p) => {
          const on = phases.includes(p);
          return (
            <motion.button
              key={p}
              type="button"
              whileTap={{ scale: 0.95 }}
              aria-pressed={on}
              onClick={() => setPhases(on ? phases.filter((x) => x !== p) : [...phases, p])}
              className={`h-8 rounded-full border px-3 text-[13px] transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`}
            >
              {p}
            </motion.button>
          );
        })}
        <select value={kommune} onChange={(e) => setKommune(e.target.value)} className="h-8 rounded-full border border-border bg-transparent px-3 text-[13px]" aria-label={t("orgs.municipality")}>
          <option value="">{t("orgs.municipality")}: alle</option>
          {KOMMUNER.map((k) => (
            <option key={k.name} value={k.name}>
              {k.name}
            </option>
          ))}
        </select>
        <AnimatePresence>
          {filtered && (
            <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-1">
              <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => (setQ(""), setPhases([]), setKommune(""), setView("all"))}>
                {t("orgs.clear")}
              </Button>
              <Button size="sm" variant="ghost" icon={<Star size={14} />} onClick={() => toast({ title: "Segment lagret", body: `${rows.length} organisasjoner · oppdateres automatisk`, tone: "success" })}>
                {t("orgs.saveView")}
              </Button>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="hidden grid-cols-[minmax(0,2.4fr)_100px_minmax(0,1fr)_120px_120px] gap-3 border-b border-border bg-secondary/50 px-4 py-2 text-xs font-medium text-muted-foreground md:grid xl:grid-cols-[minmax(0,2.2fr)_100px_minmax(0,1fr)_minmax(0,1.4fr)_120px_130px]">
          <span>Navn</span>
          <span>{t("orgs.phase")}</span>
          <span>{t("orgs.municipality")}</span>
          <span className="hidden xl:block">{t("orgs.industry")}</span>
          <span>{t("orgs.owner")}</span>
          <span className="text-right">{t("orgs.last")}</span>
        </div>
        <ul>
          <AnimatePresence initial={false}>
            {rows.map((o) => {
              const owner = staff.find((s) => s.id === o.ownerId)!;
              const fresh = flashMap[o.id] && Date.now() - flashMap[o.id]! < 2000;
              return (
                <motion.li
                  key={o.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  className={`border-b border-border last:border-0 ${fresh ? "flash" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => go({ page: "org", id: o.id })}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left transition-colors hover:bg-accent/60 md:grid-cols-[minmax(0,2.4fr)_100px_minmax(0,1fr)_120px_120px] xl:grid-cols-[minmax(0,2.2fr)_100px_minmax(0,1fr)_minmax(0,1.4fr)_120px_130px]"
                  >
                    <span className="min-w-0">
                      <motion.span layoutId={`org-name-${o.id}`} className="block truncate text-sm font-medium">
                        {o.name}
                      </motion.span>
                      <span className="block font-mono text-xs text-muted-foreground">{fmtOrgnr(o.orgnr)}</span>
                    </span>
                    <span>
                      <Badge tone={PHASE_TONE[o.phase]}>{o.phase}</Badge>
                    </span>
                    <span className="hidden truncate text-sm md:block">{o.kommune}</span>
                    <span className="hidden min-w-0 flex-wrap gap-1 xl:flex">
                      {o.tags.map((tg) => (
                        <Tag key={tg} label={tg} hue={TAG_HUES[tg] ?? 1} />
                      ))}
                    </span>
                    <span className="hidden items-center gap-2 text-sm md:flex">
                      <Avatar name={owner.name} hue={owner.hue} size={22} />
                      <span className="truncate">{owner.name.split(" ")[0]}</span>
                    </span>
                    <span className="hidden text-right text-[13px] text-muted-foreground tnum md:block">{fmtWhen(o.lastActivity, lang)}</span>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        {rows.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Ingen organisasjoner passer filteret.</p>}
      </div>
    </div>
  );
}
