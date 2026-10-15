// Primitives styled after the product's shadcn components (Base UI, Vega) with the design-system tokens:
// monochrome primary buttons, one blue accent for focus and selection, tones only where they carry meaning.
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { Check, Loader2, Minus } from "lucide-react";
import { type ButtonHTMLAttributes, type ReactNode, forwardRef, useEffect, useRef, useState } from "react";
import { fmtNumber, initials, type Lang } from "../lib/format";

export type ButtonVariant = "primary" | "outline" | "ghost" | "secondary" | "destructive";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/88 shadow-[0_1px_2px_rgb(0_0_0/0.12),inset_0_1px_0_rgb(255_255_255/0.08)]",
  outline: "border border-border bg-card text-foreground shadow-raised hover:bg-accent",
  ghost: "text-foreground hover:bg-accent",
  secondary: "bg-secondary text-secondary-foreground hover:bg-accent",
  destructive: "bg-destructive-subtle text-destructive-subtle-foreground hover:bg-destructive-subtle-hover",
};

const SIZES = {
  xs: "h-7 gap-1 px-2 text-[12.5px]",
  sm: "h-8 gap-1.5 px-2.5 text-[13px]",
  md: "h-9 gap-2 px-3.5 text-sm",
  lg: "h-11 gap-2 px-5 text-[15px]",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: keyof typeof SIZES; icon?: ReactNode; kbd?: string; loading?: boolean }
>(function Button({ variant = "outline", size = "md", icon, kbd, loading, className = "", children, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={`${/(^|\s)hidden(\s|$)/.test(className) ? "" : "inline-flex"} focus-ring shrink-0 items-center justify-center rounded-md font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-100 select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : icon}
      {children}
      {kbd && <span className={`ml-0.5 text-[11px] font-normal ${variant === "primary" ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{kbd}</span>}
    </button>
  );
});

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: "sm" | "md" }>(function IconButton(
  { label, size = "md", children, className = "", type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={`focus-ring inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground ${size === "sm" ? "size-7" : "size-8"} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
});

export function Kbd({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-border bg-background px-1 font-sans text-[11px] leading-none font-medium text-muted-foreground shadow-[0_1px_0_var(--border)] ${className}`}
    >
      {children}
    </kbd>
  );
}

/** Stable tone 1–8 for an id (tokens §2.1: avatar colour = tag-(1 + hash(id) mod 8)). */
export function toneOf(id: string): number {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 1 + (h % 8);
}

export function Avatar({ name, id, size = 24, square = false, guest = false, className = "" }: { name: string; id?: string; size?: number; square?: boolean; guest?: boolean; className?: string }) {
  return (
    <span
      className={`tone-${toneOf(id ?? name)} inline-flex shrink-0 items-center justify-center font-semibold select-none ${square ? "rounded-[28%]" : "rounded-full"} ${guest ? "outline-1 outline-offset-1 outline-input outline-dashed" : ""} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.4)), letterSpacing: "-0.01em" }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ people, size = 20, max = 4 }: { people: { id: string; name: string; dim?: boolean; guest?: boolean }[]; size?: number; max?: number }) {
  const shown = people.slice(0, max);
  return (
    <span className="inline-flex items-center">
      {shown.map((p, i) => (
        <span key={p.id} className={`rounded-full ring-2 ring-card ${i ? "-ml-1.5" : ""} ${p.dim ? "opacity-40" : ""}`} title={p.name}>
          <Avatar name={p.name} id={p.id} size={size} guest={p.guest} />
        </span>
      ))}
      {people.length > max && <span className="-ml-1 rounded-full bg-secondary px-1.5 text-[11px] font-medium ring-2 ring-card">+{people.length - max}</span>}
    </span>
  );
}

/** Label / industry chip: rounded-full, no border, always text (tokens §2.1). */
export function Chip({ label, tone, className = "" }: { label: string; tone: number; className?: string }) {
  return <span className={`tone-${tone} inline-flex h-5 items-center rounded-full px-2 text-xs font-medium whitespace-nowrap ${className}`}>{label}</span>;
}

/** A state written as text with a coloured dot: phases, stages, statuses. */
export function DotLabel({ label, tone, className = "" }: { label: string; tone: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${className}`}>
      <span className={`dot-${tone} size-1.5 shrink-0 rounded-full`} aria-hidden="true" />
      {label}
    </span>
  );
}

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";
const BADGE: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground",
  info: "bg-info-subtle text-info-subtle-foreground",
  success: "bg-success-subtle text-success-subtle-foreground",
  warning: "bg-warning-subtle text-warning-subtle-foreground",
  danger: "bg-destructive-subtle text-destructive-subtle-foreground",
};

export function Badge({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={`inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-xs font-medium whitespace-nowrap ${BADGE[tone]} ${className}`}>{children}</span>;
}

export function Card({ children, className = "", as: As = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "aside" }) {
  return <As className={`rounded-xl border border-border bg-card text-card-foreground shadow-raised ${className}`}>{children}</As>;
}

/** The header row every card on «I dag» and the record page shares: title, count, actions. */
export function CardHeader({ icon, title, count, children, className = "" }: { icon?: ReactNode; title: ReactNode; count?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={`flex min-h-11 items-center gap-2 px-4 ${className}`}>
      {icon && <span className="text-muted-foreground">{icon}</span>}
      <h2 className="text-[13px] font-semibold">{title}</h2>
      {count !== undefined && <span className="text-[13px] text-muted-foreground tnum">{count}</span>}
      <span className="flex-1" />
      {children}
    </header>
  );
}

export function Checkbox({ checked, indeterminate = false, onChange, label, className = "" }: { checked: boolean; indeterminate?: boolean; onChange: () => void; label: string; className?: string }) {
  const on = checked || indeterminate;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={`focus-ring relative inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-100 after:absolute after:-inset-x-2 after:-inset-y-1.5 ${on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-transparent hover:border-foreground/70"} ${className}`}
    >
      <AnimatePresence initial={false}>
        {on && (
          <motion.span key={indeterminate ? "i" : "c"} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 700, damping: 28 }} className="absolute">
            {indeterminate ? <Minus size={11} strokeWidth={3} /> : <Check size={11} strokeWidth={3.2} />}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

/** Line tabs (design-system §5.3: only variant="line", a 2 px bar under the active one). */
export function Tabs<T extends string>({ value, onChange, items, id, className = "" }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number; tour?: string }[]; id: string; className?: string }) {
  return (
    <div role="tablist" className={`flex items-center gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] ${className}`}>
      {items.map((it) => {
        const on = it.value === value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={on}
            data-tour={it.tour}
            onClick={() => onChange(it.value)}
            className={`focus-ring-inset relative -mb-px inline-flex h-9 shrink-0 items-center gap-1.5 rounded-t-md px-2.5 text-[13px] whitespace-nowrap transition-colors ${on ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {it.label}
            {it.count !== undefined && <span className={`text-xs tnum ${on ? "text-muted-foreground" : "text-muted-foreground/80"}`}>{it.count}</span>}
            {on && <motion.span layoutId={`tabs-${id}`} className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-foreground" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, size = "sm" }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; size?: "sm" | "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="relative inline-flex rounded-lg bg-secondary p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`focus-ring relative isolate rounded-md px-2.5 font-medium transition-colors ${size === "sm" ? "h-7 text-[13px]" : "h-8 text-sm"} ${value === o.value ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          {value === o.value && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 -z-10 rounded-md bg-background shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_1px_var(--border)]" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A number that counts to its new value. */
export function Ticker({ value, lang, digits = 0, format, start }: { value: number; lang: Lang; digits?: number; format?: (n: number) => string; start?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : (start ?? value));
  const from = useRef(start ?? value);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.6,
      ease: [0.2, 0, 0.38, 0.9],
      onUpdate: (v) => setShown(v),
      onComplete: () => {
        from.current = value;
      },
    });
    return () => {
      controls.stop();
      from.current = value;
    };
  }, [value, reduce]);
  return <span className="tnum">{format ? format(shown) : fmtNumber(shown, lang, digits)}</span>;
}

/** Countdown ring for undo windows and small progress. */
export function Ring({ progress, size = 18, stroke = 2.5, className = "" }: { progress: number; size?: number; stroke?: number; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={`-rotate-90 ${className}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))} strokeLinecap="round" />
    </svg>
  );
}

/** Capacity and progress bar (design-system CapacityMeter): the bar fills with a spring, overflow turns amber. */
export function Meter({ value, max, className = "", tone = "accent", label }: { value: number; max: number; className?: string; tone?: "accent" | "neutral" | "success"; label?: string }) {
  const p = max ? Math.min(1, value / max) : 0;
  const full = value >= max && max > 0;
  const color = tone === "success" ? "bg-success" : full ? "bg-warning" : tone === "neutral" ? "bg-foreground/70" : "bg-chart-1";
  return (
    <span role={label ? "img" : undefined} aria-label={label} className={`block h-1.5 overflow-hidden rounded-full bg-secondary ${className}`}>
      <motion.span className={`block h-full rounded-full ${color}`} initial={false} animate={{ width: `${p * 100}%` }} transition={{ type: "spring", stiffness: 140, damping: 24 }} />
    </span>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "h-9 w-full min-w-0 rounded-md border border-input bg-control-fill px-3 text-sm transition-colors placeholder:text-muted-foreground focus-visible:border-ring";

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      {icon && <span className="mb-1 inline-flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">{icon}</span>}
      <p className="text-sm font-medium">{title}</p>
      {children && <div className="max-w-[44ch] text-[13px] text-muted-foreground">{children}</div>}
      {action}
    </div>
  );
}

/** Quiet save status beside an edited field (design-system §6.2): «Lagret · Angre». */
export function SaveStatus({ onUndo, label = "Lagret", undoLabel = "Angre" }: { onUndo?: () => void; label?: string; undoLabel?: string }) {
  return (
    <motion.span initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
      <Check size={12} className="text-success" /> {label}
      {onUndo && (
        <>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={onUndo} className="focus-ring rounded text-link underline underline-offset-2">
            {undoLabel}
          </button>
        </>
      )}
    </motion.span>
  );
}
