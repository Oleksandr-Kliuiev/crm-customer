// Floating layer for menus, popovers and tooltips. Content renders into the app root and is positioned in the root's
// own coordinates, so it lines up both in the full demo and inside the scaled frame of the guided tour.
import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, type ReactNode, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Kbd } from "./ui";

const Layer = createContext<HTMLElement | null>(null);

export function LayerRoot({ className = "", children, tourRoot = false }: { className?: string; children: ReactNode; tourRoot?: boolean }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setEl} className={`relative ${className}`} data-layer-root={tourRoot ? "tour" : "app"}>
      <Layer.Provider value={el}>{children}</Layer.Provider>
    </div>
  );
}

export const useLayer = () => useContext(Layer);

export type Placement = "bottom-start" | "bottom-end" | "bottom" | "top-start" | "top" | "right-start";

function compute(anchor: HTMLElement, layer: HTMLElement, pop: HTMLElement, placement: Placement, offset: number) {
  const lr = layer.getBoundingClientRect();
  const scale = layer.offsetWidth ? lr.width / layer.offsetWidth : 1;
  const ar = anchor.getBoundingClientRect();
  const a = { left: (ar.left - lr.left) / scale, top: (ar.top - lr.top) / scale, width: ar.width / scale, height: ar.height / scale };
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  const W = layer.clientWidth;
  const H = layer.clientHeight;
  let top: number;
  let left: number;
  if (placement === "right-start") {
    left = a.left + a.width + offset;
    top = a.top;
    if (left + pw > W - 8) left = a.left - offset - pw;
  } else {
    const above = placement.startsWith("top");
    top = above ? a.top - offset - ph : a.top + a.height + offset;
    if (!above && top + ph > H - 8 && a.top - offset - ph > 8) top = a.top - offset - ph;
    if (above && top < 8) top = a.top + a.height + offset;
    left = placement.endsWith("end") ? a.left + a.width - pw : placement === "bottom" || placement === "top" ? a.left + a.width / 2 - pw / 2 : a.left;
  }
  left = Math.max(8, Math.min(left, W - pw - 8));
  top = Math.max(8, Math.min(top, H - ph - 8));
  return { top, left, anchorWidth: a.width };
}

export function Popover({
  anchor,
  open,
  onClose,
  placement = "bottom-start",
  offset = 6,
  children,
  matchWidth = false,
  trap = true,
}: {
  anchor: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  placement?: Placement;
  offset?: number;
  children: ReactNode;
  matchWidth?: boolean;
  /** Menus and popovers close on outside press and Esc; tooltips only follow the pointer. */
  trap?: boolean;
}) {
  const layer = useLayer();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; anchorWidth: number } | null>(null);

  const update = useCallback(() => {
    if (!anchor || !layer || !ref.current) return;
    setPos(compute(anchor, layer, ref.current, placement, offset));
  }, [anchor, layer, placement, offset]);

  useLayoutEffect(() => {
    if (open) update();
    else setPos(null);
  }, [open, update]);

  useEffect(() => {
    if (!open) return;
    const onMove = () => update();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
      anchor?.focus();
    };
    if (trap) {
      document.addEventListener("pointerdown", onDown, true);
      document.addEventListener("keydown", onKey, true);
    }
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, update, onClose, anchor, trap]);

  if (!layer) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          className="absolute z-[70]"
          style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden", minWidth: matchWidth ? pos?.anchorWidth : undefined, pointerEvents: trap ? undefined : "none" }}
          initial={{ opacity: 0, scale: 0.97, y: placement.startsWith("top") ? 3 : -3 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.08 } }}
          transition={{ duration: 0.13, ease: [0, 0, 0.38, 0.9] }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    layer,
  );
}

// Menu ------------------------------------------------------------------------------------------------------------

const MenuClose = createContext<() => void>(() => {});

export interface TriggerProps {
  ref: (el: HTMLElement | null) => void;
  onClick: () => void;
  "aria-expanded": boolean;
  "aria-haspopup": "menu";
}

export function Menu({
  trigger,
  children,
  placement = "bottom-start",
  label,
  width = 224,
}: {
  trigger: (p: TriggerProps) => ReactNode;
  children: ReactNode;
  placement?: Placement;
  label: string;
  width?: number;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const items = () => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [])];

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => items()[0]?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      list[(i + 1) % list.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      list[(i - 1 + list.length) % list.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      list[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      list.at(-1)?.focus();
    } else if (e.key === "Tab") {
      close();
    }
  };

  return (
    <>
      {trigger({ ref: setAnchor, onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-haspopup": "menu" })}
      <Popover anchor={anchor} open={open} onClose={close} placement={placement}>
        <div ref={menuRef} role="menu" aria-label={label} onKeyDown={onKeyDown} className="flex max-h-[min(420px,70vh)] flex-col overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-overlay panel-scroll" style={{ width }}>
          <MenuClose.Provider value={close}>{children}</MenuClose.Provider>
        </div>
      </Popover>
    </>
  );
}

export function MenuItem({
  icon,
  children,
  onSelect,
  kbd,
  hint,
  danger = false,
  keepOpen = false,
  checked,
  disabled = false,
  tour,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onSelect?: () => void;
  kbd?: string;
  hint?: ReactNode;
  danger?: boolean;
  keepOpen?: boolean;
  checked?: boolean;
  disabled?: boolean;
  tour?: string;
}) {
  const close = useContext(MenuClose);
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      tabIndex={-1}
      disabled={disabled}
      data-tour={tour}
      onClick={() => {
        onSelect?.();
        if (!keepOpen) close();
      }}
      className={`flex min-h-8 w-full shrink-0 items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-accent focus:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:[outline-offset:-2px] disabled:opacity-50 ${danger ? "text-destructive" : ""}`}
    >
      {checked !== undefined && <span className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border ${checked ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{checked && <Check size={11} strokeWidth={3.2} />}</span>}
      {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint !== undefined && <span className="shrink-0 text-xs text-muted-foreground tnum">{hint}</span>}
      {kbd && <Kbd>{kbd}</Kbd>}
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <p className="px-2 pt-1.5 pb-1 text-[11px] font-medium text-muted-foreground">{children}</p>;
}

export function MenuSeparator() {
  return <hr className="-mx-1 my-1 border-border" />;
}

// Tooltip ---------------------------------------------------------------------------------------------------------

export function Tooltip({ label, kbd, children, placement = "top" }: { label: string; kbd?: string; children: ReactNode; placement?: Placement }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const show = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), 420);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <span ref={setAnchor} className="inline-flex" onPointerEnter={show} onPointerLeave={hide} onFocusCapture={show} onBlurCapture={hide} onPointerDown={hide}>
      {children}
      <Popover anchor={anchor} open={open} onClose={hide} placement={placement} trap={false}>
        <span role="tooltip" className="flex items-center gap-1.5 rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background shadow-overlay">
          {label}
          {kbd && <span className="rounded border border-background/25 px-1 text-[10.5px] text-background/75">{kbd}</span>}
        </span>
      </Popover>
    </span>
  );
}
