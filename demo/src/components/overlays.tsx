// Side sheet, centred dialog and the toast stack with undo countdown.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useT } from "../i18n/strings";
import { springSoft } from "../lib/motion";
import { dismissToast, type Toast, undoToast, useStore } from "../lib/store";
import { IconButton, Ring } from "./ui";

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

export function Sheet({ open, onClose, title, subtitle, children, width = 520, footer }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; width?: number; footer?: ReactNode }) {
  const t = useT();
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true">
          <motion.div className="absolute inset-0 bg-black/25" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="absolute top-0 right-0 bottom-0 flex max-w-full flex-col border-l border-border bg-popover text-popover-foreground shadow-overlay"
            style={{ width }}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={springSoft}
          >
            <header className="flex items-start gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-semibold">{title}</h2>
                {subtitle && <div className="mt-0.5 text-sm text-muted-foreground">{subtitle}</div>}
              </div>
              <IconButton label={t("common.close")} onClick={onClose} data-tour="sheet-close">
                <X size={18} />
              </IconButton>
            </header>
            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Dialog({ open, onClose, title, children, width = 560 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: number }) {
  const t = useT();
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto px-4 pt-[10vh] pb-8" role="dialog" aria-modal="true">
          <motion.div className="fixed inset-0 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="relative w-full rounded-2xl border border-border bg-popover text-popover-foreground shadow-overlay"
            style={{ maxWidth: width }}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
          >
            <header className="flex items-center gap-3 px-5 pt-4 pb-2">
              <h2 className="min-w-0 flex-1 text-base font-semibold">{title}</h2>
              <IconButton label={t("common.close")} onClick={onClose}>
                <X size={18} />
              </IconButton>
            </header>
            <div className="px-5 pb-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function ToastView({ toast }: { toast: Toast }) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!toast.undoMs) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [toast.undoMs]);
  const left = toast.undoMs ? Math.max(0, toast.undoMs - (now - toast.createdAt)) : 0;
  const tone = toast.tone === "success" ? "text-success" : toast.tone === "info" ? "text-info" : "text-foreground";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
      transition={{ type: "spring", stiffness: 520, damping: 34 }}
      className="pointer-events-auto flex w-[min(380px,calc(100vw-32px))] items-start gap-3 rounded-xl border border-border bg-popover px-4 py-3 text-popover-foreground shadow-overlay"
    >
      {toast.undoMs ? (
        <span className="relative mt-0.5 inline-flex size-6 items-center justify-center text-foreground">
          <Ring progress={left / toast.undoMs} size={24} />
          <span className="absolute text-[10px] font-semibold tnum">{Math.ceil(left / 1000)}</span>
        </span>
      ) : (
        <span className={`mt-1.5 size-2 shrink-0 rounded-full bg-current ${tone}`} aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{toast.title}</p>
        {toast.body && <p className="truncate text-[13px] text-muted-foreground">{toast.body}</p>}
      </div>
      {toast.undoMs ? (
        <button type="button" className="rounded-md px-2 py-1 text-sm font-semibold text-link hover:bg-accent" onClick={() => undoToast(toast.id)}>
          {t("common.undo")}
        </button>
      ) : (
        <button type="button" aria-label={t("common.close")} className="rounded-md p-1 text-muted-foreground hover:bg-accent" onClick={() => dismissToast(toast.id)}>
          <X size={14} />
        </button>
      )}
    </motion.li>
  );
}

export function Toaster() {
  const toasts = useStore((s) => s.toasts);
  const reduce = useReducedMotion();
  return (
    <ol aria-live="polite" className="pointer-events-none fixed right-4 bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-50 flex flex-col items-end gap-2" data-reduce={reduce ? "" : undefined}>
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <ToastView key={t.id} toast={t} />
        ))}
      </AnimatePresence>
    </ol>
  );
}
