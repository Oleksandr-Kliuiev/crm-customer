// Applications board: drag a card between phases (it lifts, follows the pointer and settles with a spring), or use
// "Flytt til" from the keyboard. The product plans Pragmatic Drag and Drop (D15); the demo hand-rolls the same feel.
import { LayoutGroup, motion } from "motion/react";
import { Sparkles, TriangleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { Avatar, Ticker } from "../../components/ui";
import type { Application, Stage } from "../../data/types";
import { useT } from "../../i18n/strings";
import { moveApplication, weightedScore } from "../../lib/actions";
import { fmtKr, fmtNumber } from "../../lib/format";
import { openSheet, useStore } from "../../lib/store";

const STAGES: Stage[] = ["received", "review", "jury", "recommended", "declined"];

interface Drag {
  id: string;
  dx: number;
  dy: number;
  width: number;
  over: Stage | null;
}

export function Applications() {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const apps = useStore((s) => s.db.applications);
  const [drag, setDrag] = useState<Drag | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const pos = useRef({ left: 0, top: 0 });

  const stageAt = (x: number, y: number): Stage | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      const s = (el as HTMLElement).dataset?.stage as Stage | undefined;
      if (s) return s;
    }
    return null;
  };

  /** Pointer handling lives on window: the card under the pointer is swapped for a placeholder once the drag starts. */
  const onPointerDown = (e: React.PointerEvent, app: Application) => {
    if (e.button !== 0) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    let current: Drag | null = null;
    pos.current = { left: rect.left, top: rect.top };
    const move = (ev: PointerEvent) => {
      if (!current) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 6) return;
        current = { id: app.id, dx: start.x - rect.left, dy: start.y - rect.top, width: rect.width, over: stageAt(ev.clientX, ev.clientY) };
        setDrag(current);
      }
      pos.current = { left: ev.clientX - current.dx, top: ev.clientY - current.dy };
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
        if (target && target !== app.stage) moveApplication(app.id, target);
        setDrag(null);
      } else {
        openSheet({ kind: "app", id: app.id });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const dragged = drag ? apps.find((a) => a.id === drag.id) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex w-full flex-col gap-1">
        <p className="text-sm text-muted-foreground">{t("apps.title")}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{t("apps.call")}</h1>
        <p className="text-sm text-muted-foreground">{t("apps.dragHint")}</p>
      </header>
      <LayoutGroup>
        <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="mx-auto grid min-w-[1080px] max-w-[1400px] grid-cols-5 gap-3">
            {STAGES.map((stage) => {
              const cards = apps.filter((a) => a.stage === stage);
              const total = cards.reduce((sum, a) => sum + a.amount, 0);
              const isOver = drag?.over === stage;
              return (
                <section
                  key={stage}
                  data-stage={stage}
                  className={`flex min-h-[420px] flex-col rounded-xl border p-2 transition-colors duration-150 ${isOver ? "border-ring bg-selected" : "border-border bg-secondary/40"}`}
                >
                  <header data-stage={stage} data-tour={`col-${stage}`} className="flex items-baseline gap-2 px-1.5 pt-1 pb-2">
                    <h2 className="text-sm font-semibold">{t(`apps.${stage}`)}</h2>
                    <span className="rounded bg-background px-1.5 text-xs font-medium tnum">
                      <Ticker value={cards.length} lang={lang} />
                    </span>
                    <span className="ml-auto text-xs text-muted-foreground tnum">{fmtKr(total, lang)}</span>
                  </header>
                  <ul data-stage={stage} className="flex flex-1 flex-col gap-2">
                    {cards.map((app) =>
                      drag?.id === app.id ? (
                        <li key={app.id} className="h-[104px] rounded-lg border-2 border-dashed border-input" />
                      ) : (
                        <li key={app.id}>
                          <motion.div
                            layoutId={`card-${app.id}`}
                            transition={{ type: "spring", stiffness: 420, damping: 34 }}
                            onPointerDown={(e) => onPointerDown(e, app)}
                            data-tour={`card-${app.caseNo}`}
                            className="touch-none select-none"
                          >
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
        {drag && dragged && (
          <motion.div
            ref={ghost}
            layoutId={`card-${dragged.id}`}
            className="pointer-events-none fixed z-50"
            style={{ width: drag.width, left: pos.current.left, top: pos.current.top }}
            animate={{ rotate: 2.5, scale: 1.04 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <div className="rounded-lg shadow-overlay">
              <AppCard app={dragged} lifted />
            </div>
          </motion.div>
        )}
      </LayoutGroup>
    </div>
  );
}

function AppCard({ app, lifted = false }: { app: Application; lifted?: boolean }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === app.orgId));
  const staff = useStore((s) => s.db.staff);
  const flashed = useStore((s) => s.flash[app.id]);
  const fresh = flashed && Date.now() - flashed < 2000;
  const delivered = Object.keys(app.scores).length;
  const avg = weightedScore(app);
  return (
    <article className={`flex cursor-grab flex-col gap-2 rounded-lg border border-border bg-card p-3 text-left shadow-raised active:cursor-grabbing ${fresh && !lifted ? "flash" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] text-muted-foreground">{app.caseNo}</span>
        {app.conflictJurorId && <TriangleAlert size={13} className="text-warning" aria-label="Inhabilitet registrert" />}
        <span className="ml-auto text-xs font-medium tnum">{fmtKr(app.amount, lang)}</span>
      </div>
      <p className="text-[13px] leading-snug font-medium">{app.title}</p>
      <p className="truncate text-xs text-muted-foreground">{org?.name}</p>
      {app.stage === "jury" && (
        <div className="flex items-center gap-2">
          <div className="flex -space-x-1.5">
            {["j1", "j2", "s2"].map((j) => {
              const s = staff.find((x) => x.id === j)!;
              const done = !!app.scores[j];
              return (
                <span key={j} className={done ? "" : "opacity-35"}>
                  <Avatar name={s.name} hue={s.hue} size={20} guest={s.guest} />
                </span>
              );
            })}
          </div>
          <span className="text-xs text-muted-foreground tnum">{delivered} av 3 har vurdert</span>
        </div>
      )}
      {(app.stage === "recommended" || app.stage === "declined") && avg !== null && <span className="text-xs text-muted-foreground tnum">Vektet snitt {fmtNumber(avg, lang, 1)}</span>}
      {(app.stage === "received" || app.stage === "review") && (
        <span className="inline-flex items-center gap-1 text-xs text-info">
          <Sparkles size={12} /> KI-sammendrag klart
        </span>
      )}
      {!lifted && (
        <label className="sr-only text-xs focus-within:not-sr-only focus-within:flex focus-within:items-center focus-within:gap-2">
          {t("apps.moveTo")}
          <select value={app.stage} onChange={(e) => moveApplication(app.id, e.target.value as Stage)} onPointerDown={(e) => e.stopPropagation()}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {t(`apps.${s}`)}
              </option>
            ))}
          </select>
        </label>
      )}
    </article>
  );
}
