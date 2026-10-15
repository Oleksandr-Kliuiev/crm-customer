// "Se det i aksjon": the real demo, embedded in a scaled frame and driven by a cursor through one working day.
// Desktop only (the embedded app needs a desktop-sized frame); phones get the scene-by-scene day story instead.
import { AnimatePresence, animate, motion, useInView, useMotionValue, useReducedMotion } from "motion/react";
import { ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DemoApp } from "../app/DemoApp";
import { resetDemo, setTour, showDemo } from "../lib/store";
import { DayStoryPlayer } from "./DayStory";
import { CHAPTERS, type TourApi } from "./tour-script";

const FRAME_W = 1280;
const FRAME_H = 800;

function useDesktop(): boolean {
  const query = "(min-width: 1024px)";
  const [ok, setOk] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setOk(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return ok;
}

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

function TourDesktop() {
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const inView = useInView(wrap, { amount: 0.45 });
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
      await Promise.all([animate(cx, x, { duration: 0.75, ease }), animate(cy, y, { duration: 0.75, ease })]);
      if (signal.aborted) throw new Aborted();
      return el;
    };
    const press = async () => {
      setPresses((n) => n + 1);
      await sleep(230, signal);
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
        await sleep(500, c.signal);
      }
      for (let i = from; i < CHAPTERS.length; i++) {
        setChapter(i);
        try {
          await CHAPTERS[i]!.run(makeApi(c.signal));
        } catch (e) {
          if (e instanceof Aborted) throw e;
          console.warn(e); // a missing element skips the rest of this chapter, not the whole day
        }
      }
      setStatus("done");
    } catch (e) {
      if (!(e instanceof Aborted)) {
        console.warn(e);
        setStatus("done");
      }
    } finally {
      if (ctl.current === c) setTour(false);
    }
  };

  const pause = () => {
    ctl.current?.abort();
    setTour(false);
    setStatus("paused");
  };

  // Plays when the frame is on screen and pauses when it is not; a pause the viewer chose stays a pause.
  const autoPaused = useRef(false);
  useEffect(() => {
    if (reduce) return;
    if (active && (status === "idle" || (status === "paused" && autoPaused.current))) {
      autoPaused.current = false;
      void play(status === "idle" ? 0 : chapter);
    }
    if (!active && status === "playing") {
      pause();
      autoPaused.current = true;
    }
  }, [active]);

  useEffect(() => () => ctl.current?.abort(), []);

  const current = CHAPTERS[chapter]!;

  return (
    <div className="flex flex-col gap-5">
      <div ref={wrap} className="relative w-full overflow-hidden rounded-2xl border border-border bg-background shadow-overlay" style={{ height: FRAME_H * scale }}>
        <div ref={frame} className="absolute top-0 left-0 origin-top-left font-sans" style={{ width: FRAME_W, height: FRAME_H, transform: `scale(${scale})` }}>
          <DemoApp embedded />
          {/* The script drives the demo; the viewer takes over with «Prøv selv». */}
          <div className="absolute inset-0 z-[80]" aria-hidden="true" />
          <motion.div className="pointer-events-none absolute top-0 left-0 z-[90]" style={{ x: cx, y: cy }} aria-hidden="true">
            <AnimatePresence>
              <motion.span
                key={presses}
                className="absolute -top-5 -left-5 size-10 rounded-full border-2 border-link"
                initial={{ scale: 0.3, opacity: 0.9 }}
                animate={{ scale: 1.4, opacity: 0 }}
                transition={{ duration: 0.5 }}
              />
            </AnimatePresence>
            <motion.svg key={`c${presses}`} width="26" height="30" viewBox="0 0 26 30" initial={{ scale: 0.82 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 14 }} className="drop-shadow-md">
              <path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12.2 17 L20 17 Z" fill="var(--foreground)" stroke="var(--background)" strokeWidth="2" strokeLinejoin="round" />
            </motion.svg>
          </motion.div>
          <AnimatePresence>
            {status === "done" && (
              <motion.div className="absolute inset-0 z-[95] flex items-center justify-center bg-background/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <motion.div initial={{ scale: 0.92, y: 10 }} animate={{ scale: 1, y: 0 }} className="flex max-w-xl flex-col items-center gap-5 rounded-3xl border border-border bg-card p-10 text-center shadow-overlay">
                  <p className="font-display text-4xl font-bold tracking-tight">Det var én arbeidsdag.</p>
                  <p className="font-display text-xl text-muted-foreground">Nå er det deres tur. Alt i demoen kan klikkes på.</p>
                  <div className="flex gap-3">
                    <button type="button" onClick={() => showDemo()} className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-display text-lg font-semibold text-primary-foreground">
                      Prøv selv <ArrowRight size={19} />
                    </button>
                    <button type="button" onClick={() => void play(0)} className="inline-flex h-12 items-center gap-2 rounded-xl border border-border px-6 font-display text-lg font-semibold">
                      <RotateCcw size={18} /> Se igjen
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="min-h-[92px]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={chapter} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
              <p className="font-mono text-sm text-link">
                {chapter + 1} / {CHAPTERS.length}
              </p>
              <p className="text-[clamp(1.25rem,2vw,1.6rem)] leading-snug font-bold tracking-tight">{current.title}</p>
              <p className="max-w-[70ch] text-[16px] leading-relaxed text-muted-foreground">{current.text}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {status === "playing" ? (
            <button type="button" onClick={() => ((autoPaused.current = false), pause())} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 font-semibold hover:bg-accent">
              <Pause size={17} /> Pause
            </button>
          ) : (
            <button type="button" onClick={() => void play(status === "done" ? 0 : chapter)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 font-semibold hover:bg-accent">
              <Play size={17} /> {status === "done" ? "Se igjen" : "Spill av"}
            </button>
          )}
          <button type="button" onClick={() => showDemo()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground">
            Prøv selv <ArrowRight size={17} />
          </button>
        </div>
      </div>
      <ol className="grid grid-cols-6 gap-2" aria-label="Kapitler">
        {CHAPTERS.map((c, i) => (
          <li key={c.title}>
            <button type="button" onClick={() => void play(i)} className="group flex w-full flex-col gap-1.5 text-left" aria-current={i === chapter ? "step" : undefined}>
              <span className="relative h-1 overflow-hidden rounded-full bg-secondary">
                {(i < chapter || status === "done") && <span className="absolute inset-0 bg-link" />}
                {i === chapter && status === "playing" && <motion.span className="absolute inset-y-0 left-0 bg-link" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: c.seconds, ease: "linear" }} />}
              </span>
              <span className={`truncate text-[13px] ${i === chapter ? "font-semibold" : "text-muted-foreground group-hover:text-foreground"}`}>{c.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Tour() {
  const desktop = useDesktop();
  return (
    <section id="aksjon" className="scroll-mt-16 border-b border-border bg-wash">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-20 sm:px-6 lg:py-28">
        <div className="flex max-w-3xl flex-col gap-4">
          <p className="eyebrow">Se det i aksjon</p>
          <h2 className="text-[clamp(2rem,4.4vw,3.4rem)] leading-[1.05] font-bold tracking-[-0.025em]">{desktop ? "En arbeidsdag på drøyt ett minutt" : "En arbeidsdag i seks scener"}</h2>
          <p className="max-w-[62ch] text-[18px] leading-relaxed text-muted-foreground">
            {desktop
              ? "Dette er ikke et opptak. Det er det ekte systemet med fiktive data, og det spiller av seg selv. Trykk «Prøv selv» når som helst for å ta over."
              : "På en større skjerm spiller det ekte systemet av seg selv her. På mobilen kan dere bla gjennom dagen, og hver scene kan prøves i demoen."}
          </p>
        </div>
        {desktop ? <TourDesktop /> : <DayStoryPlayer />}
      </div>
    </section>
  );
}
