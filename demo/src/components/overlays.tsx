// Panels and feedback. SidePanel is the non-modal peek (design-system §4.3): no dimming, the list stays usable, Esc
// closes it. Sheet and Dialog are modal. All of them position inside the app root, never the browser window.
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Info, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useL } from "../i18n/l";
import { dismissToast, type Toast, undoToast, useStore } from "../lib/store";
import { IconButton, Ring } from "./ui";

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const t = e.target as HTMLElement;
      // Esc in a field first leaves the field; a second Esc closes the panel.
      if (t.matches("input, textarea, select") && t.closest("[data-panel]")) {
        t.blur();
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

const panelSpring = { type: "spring", stiffness: 420, damping: 40, mass: 0.8 } as const;

/** Non-modal panel on the right edge of the content area: peek, application, e-mail from a template. */
export function SidePanel({
  open,
  onClose,
  label,
  header,
  children,
  footer,
  width = 460,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  const l = useL();
  const headRef = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useEffect(() => {
    if (open) requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }));
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="panel"
          data-panel=""
          aria-label={label}
          className="absolute top-0 right-0 bottom-0 z-40 flex max-w-full flex-col border-l border-border bg-popover text-popover-foreground shadow-overlay"
          style={{ width }}
          initial={{ x: "102%" }}
          animate={{ x: 0 }}
          exit={{ x: "102%", transition: { duration: 0.16, ease: [0.2, 0, 1, 0.9] } }}
          transition={panelSpring}
        >
          <div className="flex items-start gap-2 border-b border-border px-5 pt-4 pb-3">
            <div ref={headRef} tabIndex={-1} className="min-w-0 flex-1 outline-none">
              {header}
            </div>
            <IconButton label={`${l("Lukk", "Close")} (Esc)`} onClick={onClose} data-tour="sheet-close" className="-mt-1 -mr-2">
              <X size={17} />
            </IconButton>
          </div>
          <div className="panel-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex items-center gap-2 border-t border-border px-5 py-3">{footer}</div>}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/** Modal side sheet for creation flows (design-system §4.3 «Hurtig opprettelse»). */
export function Sheet({ open, onClose, title, subtitle, children, width = 500, footer }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; width?: number; footer?: ReactNode }) {
  const l = useL();
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-50" role="dialog" aria-modal="true" data-panel="">
          <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="absolute top-2 right-2 bottom-2 flex max-w-[calc(100%-16px)] flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay"
            style={{ width }}
            initial={{ x: "105%" }}
            animate={{ x: 0 }}
            exit={{ x: "105%", transition: { duration: 0.16 } }}
            transition={panelSpring}
          >
            <header className="flex items-start gap-3 border-b border-border px-5 pt-4 pb-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold">{title}</h2>
                {subtitle && <div className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</div>}
              </div>
              <IconButton label={l("Lukk", "Close")} onClick={onClose} data-tour="sheet-close" className="-mt-1 -mr-2">
                <X size={17} />
              </IconButton>
            </header>
            <div className="panel-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
            {footer && <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Dialog({ open, onClose, title, children, width = 520, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: number; footer?: ReactNode }) {
  const l = useL();
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 pt-[12vh] pb-8" role="dialog" aria-modal="true" data-panel="">
          <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            className="relative w-full rounded-xl border border-border bg-popover text-popover-foreground shadow-overlay"
            style={{ maxWidth: width }}
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ type: "spring", stiffness: 480, damping: 36 }}
          >
            <header className="flex items-center gap-3 px-5 pt-4 pb-1">
              <h2 className="min-w-0 flex-1 text-base font-semibold">{title}</h2>
              <IconButton label={l("Lukk", "Close")} onClick={onClose} className="-mr-2">
                <X size={17} />
              </IconButton>
            </header>
            <div className="px-5 pt-1 pb-5">{children}</div>
            {footer && <footer className="flex items-center justify-end gap-2 rounded-b-xl border-t border-border bg-secondary/40 px-5 py-3">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function ToastView({ toast }: { toast: Toast }) {
  const l = useL();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!toast.undoMs) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [toast.undoMs]);
  const left = toast.undoMs ? Math.max(0, toast.undoMs - (now - toast.createdAt)) : 0;
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14 } }}
      transition={{ type: "spring", stiffness: 520, damping: 36 }}
      role="status"
      className="pointer-events-auto flex w-[min(360px,calc(100vw-32px))] items-center gap-3 rounded-lg border border-border bg-popover py-2.5 pr-2 pl-3 text-popover-foreground shadow-overlay"
    >
      {toast.undoMs ? (
        <span className="relative inline-flex size-5 shrink-0 items-center justify-center text-foreground">
          <Ring progress={left / toast.undoMs} size={20} stroke={2} />
          <span className="absolute text-[9px] font-semibold tnum">{Math.ceil(left / 1000)}</span>
        </span>
      ) : toast.tone === "success" ? (
        <CircleCheck size={17} className="shrink-0 text-success" />
      ) : (
        <Info size={17} className={`shrink-0 ${toast.tone === "info" ? "text-info" : "text-muted-foreground"}`} />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium">{toast.title}</p>
        {toast.body && <p className="truncate text-xs text-muted-foreground">{toast.body}</p>}
      </div>
      {toast.undoMs ? (
        <button type="button" className="focus-ring rounded-md px-2 py-1 text-[13px] font-medium text-link hover:bg-accent" onClick={() => undoToast(toast.id)}>
          {l("Angre", "Undo")}
        </button>
      ) : (
        <IconButton label={l("Lukk", "Close")} size="sm" onClick={() => dismissToast(toast.id)}>
          <X size={14} />
        </IconButton>
      )}
    </motion.li>
  );
}

export function Toaster() {
  const toasts = useStore((s) => s.toasts);
  return (
    <ol aria-live="polite" className="pointer-events-none absolute right-4 bottom-4 z-[60] flex flex-col items-end gap-2 max-lg:right-1/2 max-lg:bottom-20 max-lg:translate-x-1/2">
      <AnimatePresence initial={false}>
        {toasts.slice(-3).map((t) => (
          <ToastView key={t.id} toast={t} />
        ))}
      </AnimatePresence>
    </ol>
  );
}
