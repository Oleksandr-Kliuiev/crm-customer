// The product in the proposal: the real demo in a scaled frame. At rest it is a still view of «I dag»; «Se en
// omvisning» lets a cursor play one working day (about a minute), and the viewer can stop or open the demo any time.
import { AnimatePresence, animate, motion, useInView, useMotionValue } from "motion/react";
import { ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DemoApp } from "../app/DemoApp";
import { resetDemo, setTour, showDemo } from "../lib/store";
import { CHAPTERS, type TourApi } from "./tour-script";

const FRAME_W = 1280;
const FRAME_H = 800;

// A hidden tab throttles animation frames, so the tour waits for the viewer to come back.
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

class Aborted extends Error {}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Aborted());
    const id = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (window.clearTimeout(id), reject(new Aborted())), { once: true });
  });
}

type Status = "idle" | "playing" | "paused" | "done";

export function TourFrame() {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const inView = useInView(wrap, { amount: 0.4 });
  const visible = usePageVisible();
  const active = inView && visible;
  const [chapter, setChapter] = useState(0);
  const [status, setStatus] = useState<Status>("idle");
  const ctl = useRef<AbortController | null>(null);
  const cx = useMotionValue(FRAME_W / 2);
  const cy = useMotionValue(FRAME_H / 2);
  const [presses, setPresses] = useState(0);

  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(([entry]) => setScale(entry!.contentRect.width / FRAME_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const makeApi = (signal: AbortSignal): TourApi => {
    const find = async (target: string): Promise<HTMLElement> => {
      for (let waited = 0; waited < 4000; waited += 80) {
        const el = frame.current?.querySelector<HTMLElement>(`[data-tour="${target}"]`);
        if (el) return el;
        await sleep(80, signal);
      }
      throw new Error(`tour target not found: ${target}`);
    };
    // Scrolls every scroller between the element and the frame (innermost first) until the element is in view;
    // never the page itself.
    const reveal = async (el: HTMLElement) => {
      for (let box = el.parentElement; box && box !== frame.current; box = box.parentElement) {
        if (!/auto|scroll/.test(getComputedStyle(box).overflowY) || box.scrollHeight <= box.clientHeight) continue;
        const b = box.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        if (r.top < b.top + 40 || r.bottom > b.bottom - 40) {
          box.scrollBy({ top: (r.top - b.top - b.height / 3) / scaleRef.current, behavior: "smooth" });
          await sleep(450, signal);
        }
      }
    };
    const point = async (target: string) => {
      const el = await find(target);
      await reveal(el);
      const f = frame.current!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const s = scaleRef.current;
      const x = (r.left + Math.min(r.width / 2, 120) - f.left) / s;
      const y = (r.top + Math.min(r.height / 2, 22) - f.top) / s;
      const ease = [0.45, 0, 0.2, 1] as const;
      await Promise.all([animate(cx, x, { duration: 0.7, ease }), animate(cy, y, { duration: 0.7, ease })]);
      if (signal.aborted) throw new Aborted();
      return el;
    };
    const press = async () => {
      setPresses((n) => n + 1);
      await sleep(220, signal);
    };
    return {
      sleep: (ms) => sleep(ms, signal),
      point,
      press,
      click: async (target, action) => {
        const el = await point(target);
        await press();
        if (action) action();
        else el.click();
      },
      type: async (target, text) => {
        const el = (await point(target)) as HTMLTextAreaElement | HTMLInputElement;
        el.focus({ preventScroll: true });
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;
        for (let i = 1; i <= text.length; i++) {
          setter.call(el, text.slice(0, i));
          el.dispatchEvent(new Event("input", { bubbles: true }));
          await sleep(24, signal);
        }
      },
    };
  };

  const play = async (from: number) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setTour(true);
    setStatus("playing");
    try {
      if (from === 0) {
        resetDemo();
        await sleep(400, c.signal);
      }
      for (let i = from; i < CHAPTERS.length; i++) {
        setChapter(i);
        try {
          await CHAPTERS[i]!.run(makeApi(c.signal));
        } catch (e) {
          if (e instanceof Aborted) throw e;
          console.warn(e); // a missing element skips the rest of this scene, not the whole day
        }
      }
      setStatus("done");
    } catch (e) {
      if (!(e instanceof Aborted)) setStatus("done");
    } finally {
      if (ctl.current === c) setTour(false);
    }
  };

  const pause = () => {
    ctl.current?.abort();
    setTour(false);
    setStatus("paused");
  };

  // Pauses when the frame leaves the screen or the tab is hidden; never starts by itself.
  useEffect(() => {
    if (!active && status === "playing") pause();
  }, [active]);
  useEffect(() => () => ctl.current?.abort(), []);

  const current = CHAPTERS[chapter]!;

  return (
    <div className="flex flex-col gap-5">
      <div ref={wrap} className="relative w-full overflow-hidden rounded-xl border border-border bg-background shadow-[0_24px_60px_-28px_rgb(0_0_0/0.35)]" style={{ height: FRAME_H * scale }}>
        <p className="sr-only">Bilde av CRM-et: startsiden «I dag». Start omvisningen eller åpne demoen for å bruke det.</p>
        {/* Inert at rest: a picture of the product, out of the tab order; the tour lifts it while it plays. */}
        <div ref={frame} inert={status !== "playing"} className="absolute top-0 left-0 origin-top-left" style={{ width: FRAME_W, height: FRAME_H, transform: `scale(${scale})` }}>
          <DemoApp embedded />
          {/* At rest the frame is a picture of the product; during the tour the script drives it. */}
          <div className="absolute inset-0 z-[80]" aria-hidden="true" />
          {status === "playing" && (
            <motion.div className="pointer-events-none absolute top-0 left-0 z-[90]" style={{ x: cx, y: cy }} aria-hidden="true">
              <AnimatePresence>
                <motion.span key={presses} className="absolute -top-5 -left-5 size-10 rounded-full border-2 border-ring" initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 1.4, opacity: 0 }} transition={{ duration: 0.5 }} />
              </AnimatePresence>
              <motion.svg key={`c${presses}`} width="26" height="30" viewBox="0 0 26 30" initial={{ scale: 0.84 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 16 }} className="drop-shadow-md">
                <path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12.2 17 L20 17 Z" fill="var(--foreground)" stroke="var(--background)" strokeWidth="2" strokeLinejoin="round" />
              </motion.svg>
            </motion.div>
          )}
        </div>
        <AnimatePresence>
          {status !== "playing" && (
            <motion.div className="absolute inset-0 z-10 flex items-end justify-center bg-gradient-to-t from-background/90 via-background/20 to-transparent pb-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-border bg-popover/95 p-1.5 shadow-overlay backdrop-blur">
                <button type="button" onClick={() => void play(status === "paused" ? chapter : 0)} className="focus-ring inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-sans text-[15px] font-medium text-primary-foreground hover:bg-primary/90">
                  {status === "done" ? <RotateCcw size={17} /> : <Play size={17} />}
                  {status === "paused" ? "Fortsett omvisningen" : status === "done" ? "Se omvisningen igjen" : "Se en omvisning · 1 min"}
                </button>
                <button type="button" onClick={() => showDemo({ page: "today" })} className="focus-ring inline-flex h-11 items-center gap-2 rounded-xl px-4 font-sans text-[15px] font-medium hover:bg-accent">
                  Utforsk selv <ArrowRight size={16} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="min-h-[72px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={status === "idle" ? "idle" : chapter} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}>
              {status === "idle" ? (
                <p className="max-w-[70ch] text-[15px] leading-relaxed text-muted-foreground">Dette er det ekte systemet med fiktive data, ikke et opptak. Omvisningen viser seks situasjoner fra en arbeidsdag; du kan stoppe den når som helst.</p>
              ) : (
                <>
                  <p className="font-sans text-xs text-muted-foreground tnum">
                    {chapter + 1} av {CHAPTERS.length}
                  </p>
                  <p className="text-[17px] font-semibold">{current.title}</p>
                  <p className="max-w-[70ch] text-[15px] leading-relaxed text-muted-foreground">{current.text}</p>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        {status === "playing" && (
          <button type="button" onClick={pause} className="focus-ring inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 font-sans text-sm font-medium hover:bg-accent">
            <Pause size={16} /> Pause
          </button>
        )}
      </div>
      <ol className="grid grid-cols-3 gap-x-3 gap-y-2 lg:grid-cols-6" aria-label="Situasjoner i omvisningen">
        {CHAPTERS.map((c, i) => (
          <li key={c.title}>
            <button type="button" onClick={() => void play(i)} className="group flex w-full flex-col gap-1.5 text-left" aria-current={i === chapter && status !== "idle" ? "step" : undefined}>
              <span className="relative h-0.5 overflow-hidden rounded-full bg-border">
                {status !== "idle" && (i < chapter || status === "done") && <span className="absolute inset-0 bg-foreground/60" />}
                {i === chapter && status === "playing" && <motion.span className="absolute inset-y-0 left-0 bg-foreground" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: c.seconds, ease: "linear" }} />}
              </span>
              <span className={`truncate font-sans text-[13px] ${i === chapter && status !== "idle" ? "font-medium text-foreground" : "text-muted-foreground group-hover:text-foreground"}`}>{c.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
