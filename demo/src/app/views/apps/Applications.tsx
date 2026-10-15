// Applications (design-system §4.8): one board per call, phases as columns with count and amount, cards that lift and
// follow the pointer, «Flytt til» from the keyboard, a closed phase folded away, and the same data as a list.
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ChevronsLeftRight, MoreHorizontal, Share2, Sparkles, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, MenuItem, MenuLabel, useLayer } from "../../../components/float";
import { Avatar, AvatarStack, Button, DotLabel, IconButton, Segmented, Ticker } from "../../../components/ui";
import { CALL_NAME } from "../../../data/seed-programs";
import type { Application, Stage } from "../../../data/types";
import { useL } from "../../../i18n/l";
import { moveApplication, weightedScore } from "../../../lib/actions";
import { addDays, dayDiff, fmtDate, fmtKr, fmtNumber, NOW } from "../../../lib/format";
import { openSheet, toast, useStore } from "../../../lib/store";
import { PageHeader } from "../../chrome";

export const STAGES: Stage[] = ["received", "review", "jury", "recommended", "declined"];
export const STAGE_TONE: Record<Stage, number> = { received: 2, review: 3, jury: 5, recommended: 4, declined: 1 };

export function useStageLabel() {
  const l = useL();
  return (s: Stage) => ({ received: l("Mottatt", "Received"), review: l("Under vurdering", "In review"), jury: l("Hos juryen", "With the jury"), recommended: l("Innstilt", "Recommended"), declined: l("Avslått", "Declined") })[s];
}

/** Move with the toast design-system §4.8 asks for: «Flyttet til Jury · Angre». */
export function moveWithUndo(app: Application, stage: Stage, label: (s: Stage) => string, l: (nb: string, en: string) => string) {
  if (app.stage === stage) return;
  const before = app.stage;
  moveApplication(app.id, stage);
  toast({ title: l(`Flyttet til «${label(stage)}»`, `Moved to «${label(stage)}»`), body: `${app.caseNo} · ${app.title}`, undoMs: 10_000 }, { undo: () => moveApplication(app.id, before) });
}

interface Drag {
  id: string;
  dx: number;
  dy: number;
  width: number;
  over: Stage | null;
}

export function Applications() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const apps = useStore((s) => s.db.applications);
  const label = useStageLabel();
  const [mode, setMode] = useState<"board" | "list">("board");
  const [folded, setFolded] = useState<Set<Stage>>(new Set(["declined"]));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announce, setAnnounce] = useState("");
  const ghost = useRef<HTMLDivElement>(null);
  const pos = useRef({ left: 0, top: 0 });
  const layer = useLayer();

  const stageAt = (x: number, y: number): Stage | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const s = (el as HTMLElement).dataset?.stage as Stage | undefined;
      if (s) return s;
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent, app: Application) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const root = (e.currentTarget as HTMLElement).closest("[data-layer-root]") as HTMLElement | null;
    const rr = root?.getBoundingClientRect();
    const scale = root && rr ? rr.width / root.offsetWidth : 1;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    let current: Drag | null = null;
    const toLocal = (x: number, y: number) => ({ left: (x - (rr?.left ?? 0)) / scale, top: (y - (rr?.top ?? 0)) / scale });
    const move = (ev: PointerEvent) => {
      if (!current) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
        current = { id: app.id, dx: (start.x - rect.left) / scale, dy: (start.y - rect.top) / scale, width: rect.width / scale, over: stageAt(ev.clientX, ev.clientY) };
        setDrag(current);
      }
      const p = toLocal(ev.clientX, ev.clientY);
      pos.current = { left: p.left - current.dx, top: p.top - current.dy };
      if (ghost.current) {
        ghost.current.style.left = `${pos.current.left}px`;
        ghost.current.style.top = `${pos.current.top}px`;
      }
      const over = stageAt(ev.clientX, ev.clientY);
      if (over !== current.over) {
        current = { ...current, over };
        setDrag(current);
      }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (current) {
        const target = stageAt(ev.clientX, ev.clientY) ?? current.over;
        if (target && target !== app.stage) {
          moveWithUndo(app, target, label, l);
          setAnnounce(l(`${app.title} flyttet fra ${label(app.stage)} til ${label(target)}`, `${app.title} moved from ${label(app.stage)} to ${label(target)}`));
        }
        setDrag(null);
      } else openSheet({ kind: "app", id: app.id });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const dragged = drag ? apps.find((a) => a.id === drag.id) : undefined;
  const total = apps.reduce((s, a) => s + a.amount, 0);

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        crumbs={[{ label: l("Søknader", "Applications") }]}
        title={CALL_NAME}
        meta={
          <span className="text-[13px] text-muted-foreground tnum">
            {l("Frist", "Deadline")} {fmtDate(addDays(NOW, 17), lang)} · {apps.length} {l("søknader", "applications")} · {fmtKr(total, lang)} {l("søkt", "requested")}
          </span>
        }
        actions={
          <>
            <Segmented
              label={l("Visning", "View")}
              value={mode}
              onChange={setMode}
              options={[
                { value: "board", label: l("Tavle", "Board") },
                { value: "list", label: l("Liste", "List") },
              ]}
            />
            <Button size="sm" icon={<Share2 size={15} />} onClick={() => toast({ title: l("Juryen har tilgang", "The jury has access"), body: l("3 jurymedlemmer · 2 eksterne gjester", "3 jury members · 2 external guests"), tone: "info" })}>
              {l("Jury og tilgang", "Jury and access")}
            </Button>
          </>
        }
      />
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {mode === "board" ? (
        <LayoutGroup>
          <div className="panel-scroll flex-1 overflow-x-auto px-5 pb-4 lg:px-6" role="region" aria-label={l("Søknadstavle", "Application board")} tabIndex={0}>
            <div className="flex min-h-[520px] gap-3">
              {STAGES.map((stage) => {
                const cards = apps.filter((a) => a.stage === stage);
                const sum = cards.reduce((s, a) => s + a.amount, 0);
                const isOver = drag?.over === stage;
                if (folded.has(stage) && !isOver)
                  return (
                    <button
                      key={stage}
                      type="button"
                      data-stage={stage}
                      onClick={() => setFolded(new Set([...folded].filter((s) => s !== stage)))}
                      className="focus-ring flex w-11 shrink-0 flex-col items-center gap-3 rounded-xl bg-sunken py-3 text-[13px] text-muted-foreground hover:text-foreground"
                      aria-label={l(`Vis ${label(stage)}`, `Show ${label(stage)}`)}
                    >
                      <ChevronsLeftRight size={15} />
                      <span className="[writing-mode:vertical-rl]">
                        {label(stage)} · {cards.length}
                      </span>
                    </button>
                  );
                return (
                  <section key={stage} data-stage={stage} aria-label={label(stage)} className={`flex max-w-[320px] min-w-[228px] flex-1 flex-col rounded-xl p-1.5 transition-colors duration-150 ${isOver ? "bg-selected outline-2 outline-ring/60 outline-dashed" : "bg-sunken"}`}>
                    <header data-stage={stage} data-tour={`col-${stage}`} className="flex items-center gap-2 px-2 pt-1 pb-2">
                      <DotLabel label={label(stage)} tone={STAGE_TONE[stage]} className="text-[13px] font-medium" />
                      <span className="text-xs text-muted-foreground tnum">
                        <Ticker value={cards.length} lang={lang} />
                      </span>
                      <span className="ml-auto text-xs text-muted-foreground tnum">{fmtKr(sum, lang)}</span>
                      {stage === "declined" && (
                        <IconButton label={l("Skjul kolonnen", "Fold the column")} size="sm" onClick={() => setFolded(new Set([...folded, stage]))} className="-mr-1 size-6">
                          <ChevronsLeftRight size={13} />
                        </IconButton>
                      )}
                    </header>
                    <ul data-stage={stage} className="flex flex-1 flex-col gap-1.5">
                      {cards.map((app) =>
                        drag?.id === app.id ? (
                          <li key={app.id} className="h-[112px] rounded-lg border-2 border-dashed border-input/60" />
                        ) : (
                          <li key={app.id}>
                            <motion.div layoutId={`card-${app.id}`} transition={{ type: "spring", stiffness: 460, damping: 38 }} onPointerDown={(e) => onPointerDown(e, app)} data-tour={`card-${app.caseNo}`} className="touch-none select-none">
                              <AppCard app={app} />
                            </motion.div>
                          </li>
                        ),
                      )}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>
          {drag &&
            dragged &&
            layer &&
            createPortal(
              <motion.div ref={ghost} layoutId={`card-${dragged.id}`} className="pointer-events-none absolute z-[65]" style={{ width: drag.width, left: pos.current.left, top: pos.current.top }} animate={{ rotate: 2, scale: 1.03 }} transition={{ type: "spring", stiffness: 420, damping: 30 }}>
                <div className="rounded-lg shadow-overlay">
                  <AppCard app={dragged} lifted />
                </div>
              </motion.div>,
              layer,
            )}
        </LayoutGroup>
      ) : (
        <AppList />
      )}
    </div>
  );
}

function AppCard({ app, lifted = false }: { app: Application; lifted?: boolean }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === app.orgId));
  const staff = useStore((s) => s.db.staff);
  const flashed = useStore((s) => s.flash[app.id]);
  const label = useStageLabel();
  const fresh = !!flashed && Date.now() - flashed < 2000;
  const jurors = ["j1", "j2", "s2"].map((j) => staff.find((x) => x.id === j)!);
  const delivered = jurors.filter((j) => app.scores[j.id]?.every((v) => v > 0)).length;
  const avg = weightedScore(app);
  const days = -dayDiff(app.submittedAt);
  return (
    <article
      tabIndex={lifted ? -1 : 0}
      onKeyDown={(e) => e.key === "Enter" && openSheet({ kind: "app", id: app.id })}
      className={`group focus-ring relative flex cursor-grab flex-col gap-2 rounded-lg border border-border bg-card p-3 shadow-raised transition-[box-shadow,border-color] hover:border-foreground/15 hover:shadow-[0_2px_8px_rgb(0_0_0/0.06)] active:cursor-grabbing ${fresh && !lifted ? "flash" : ""}`}
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="whitespace-nowrap tabular-nums slashed-zero">{app.caseNo}</span>
        {app.conflictJurorId && <TriangleAlert size={12} className="text-warning-subtle-foreground" aria-label={l("Inhabilitet registrert", "Conflict of interest registered")} />}
        <span className="ml-auto font-medium whitespace-nowrap text-foreground tnum">{fmtKr(app.amount, lang)}</span>
        {!lifted && (
          <Menu
            label={l(`Handlinger for ${app.title}`, `Actions for ${app.title}`)}
            placement="bottom-end"
            width={210}
            trigger={(p) => (
              <IconButton {...p} label={l(`Handlinger for ${app.title}`, `Actions for ${app.title}`)} size="sm" className="absolute top-2 right-2 size-6 bg-card opacity-0 shadow-[0_0_0_4px_var(--card)] group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100">
                <MoreHorizontal size={15} />
              </IconButton>
            )}
          >
            <MenuLabel>{l("Flytt til fase", "Move to phase")}</MenuLabel>
            {STAGES.map((s) => (
              <MenuItem key={s} checked={app.stage === s} onSelect={() => moveWithUndo(app, s, label, l)}>
                <DotLabel label={label(s)} tone={STAGE_TONE[s]} />
              </MenuItem>
            ))}
          </Menu>
        )}
      </div>
      <p className="line-clamp-2 text-[13.5px] leading-snug font-medium">{app.title}</p>
      {org && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Avatar name={org.name} id={org.id} size={16} square />
          <span className="truncate">{org.name}</span>
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
        {app.stage === "jury" ? (
          <>
            <AvatarStack people={jurors.map((j) => ({ id: j.id, name: j.name, guest: j.guest, dim: !app.scores[j.id]?.every((v) => v > 0) }))} size={18} />
            <span className="tnum">
              {delivered}/3 {l("vurdert", "scored")}
            </span>
          </>
        ) : app.stage === "recommended" || app.stage === "declined" ? (
          <>
            <span className="font-medium text-foreground tnum">{avg !== null ? fmtNumber(avg, lang, 1) : "–"}</span>
            <span className="h-1 w-12 overflow-hidden rounded-full bg-secondary">
              <span className={`block h-full rounded-full ${app.stage === "recommended" ? "bg-success" : "bg-foreground/40"}`} style={{ width: `${((avg ?? 0) / 5) * 100}%` }} />
            </span>
            <span>{l("snitt", "average")}</span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1 text-info-subtle-foreground">
            <Sparkles size={12} /> {l("KI-sammendrag", "AI summary")}
          </span>
        )}
        <span className={`ml-auto tnum ${app.stage === "review" && days > 7 ? "font-medium text-warning-subtle-foreground" : ""}`}>{days === 0 ? l("i dag", "today") : `${days} d`}</span>
      </div>
    </article>
  );
}

function AppList() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const apps = useStore((s) => s.db.applications);
  const orgs = useStore((s) => s.db.orgs);
  const label = useStageLabel();
  return (
    <div className="overflow-x-auto px-2 pb-4 lg:px-4">
      <table className="w-full min-w-[820px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            {[l("Saksnr.", "Case no."), l("Tittel", "Title"), l("Organisasjon", "Organisation"), l("Beløp", "Amount"), l("Snitt", "Average"), l("Mottatt", "Received")].map((h, i) => (
              <th key={h} scope="col" className={`h-9 px-3 font-medium ${i >= 3 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        {STAGES.map((stage) => {
          const rows = apps.filter((a) => a.stage === stage);
          return (
            <tbody key={stage}>
              <tr>
                <th colSpan={6} scope="colgroup" className="border-b border-border bg-sunken px-3 py-1.5 text-left text-xs font-medium">
                  <DotLabel label={`${label(stage)} · ${rows.length}`} tone={STAGE_TONE[stage]} />
                </th>
              </tr>
              <AnimatePresence initial={false}>
                {rows.map((a) => {
                  const avg = weightedScore(a);
                  return (
                    <tr key={a.id} onClick={() => openSheet({ kind: "app", id: a.id })} className="cursor-default hover:bg-accent/50 [&>td]:h-10 [&>td]:border-b [&>td]:border-border [&>td]:px-3">
                      <td className="text-xs text-muted-foreground tabular-nums slashed-zero">{a.caseNo}</td>
                      <td className="max-w-[320px] truncate font-medium">{a.title}</td>
                      <td className="text-[13px]">{orgs.find((o) => o.id === a.orgId)?.name}</td>
                      <td className="text-right text-[13px] tnum">{fmtKr(a.amount, lang)}</td>
                      <td className="text-right text-[13px] tnum">{avg !== null ? fmtNumber(avg, lang, 1) : "–"}</td>
                      <td className="text-right text-[13px] text-muted-foreground tnum">{fmtDate(a.submittedAt, lang)}</td>
                    </tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
