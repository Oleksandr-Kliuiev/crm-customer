// Small primitives styled like the product's shadcn/Base UI components (tokens from docs/design/tokens.md).
import { animate, motion, useReducedMotion } from "motion/react";
import { type ButtonHTMLAttributes, type ReactNode, forwardRef, useEffect, useRef, useState } from "react";
import { fmtNumber, initials, type Lang } from "../lib/format";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90 border border-primary",
  secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/70 border border-transparent",
  outline: "border border-input bg-transparent hover:bg-accent text-foreground",
  ghost: "border border-transparent hover:bg-accent text-foreground",
  danger: "bg-destructive text-white hover:bg-destructive/90 border border-destructive",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; icon?: ReactNode }
>(function Button({ variant = "outline", size = "md", icon, className = "", children, ...rest }, ref) {
  const sizes = { sm: "h-8 px-2.5 text-[13px] gap-1.5", md: "h-9 px-3.5 text-sm gap-2", lg: "h-11 px-5 text-[15px] gap-2" };
  return (
    <button
      ref={ref}
      type="button"
      className={`${/(^|\s)hidden(\s|$)/.test(className) ? "" : "inline-flex"} shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-50 ${sizes[size]} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});

export function IconButton({ label, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: "neutral" | "info" | "success" | "warning" | "danger"; className?: string }) {
  const tones = {
    neutral: "bg-secondary text-secondary-foreground",
    info: "bg-info-subtle text-info-subtle-foreground",
    success: "bg-success-subtle text-success-subtle-foreground",
    warning: "bg-warning-subtle text-warning-subtle-foreground",
    danger: "bg-destructive-subtle text-destructive-subtle-foreground",
  };
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]} ${className}`}>{children}</span>;
}

export function Tag({ label, hue }: { label: string; hue: number }) {
  return (
    <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: `var(--tag-${hue})`, color: `var(--tag-${hue}-fg)` }}>
      {label}
    </span>
  );
}

export function Avatar({ name, hue, size = 28, guest = false }: { name: string; hue: number; size?: number; guest?: boolean }) {
  return (
    <span
      className={`avatar inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${guest ? "ring-1 ring-dashed ring-input" : ""}`}
      style={{ ["--h" as string]: hue, width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-background px-1 font-sans text-[11px] text-muted-foreground">{children}</kbd>;
}

export function Card({ children, className = "", as: As = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <As className={`rounded-xl border border-border bg-card text-card-foreground shadow-raised ${className}`}>{children}</As>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="relative inline-flex rounded-lg bg-secondary p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`relative isolate h-7 rounded-md px-2.5 text-[13px] font-medium transition-colors ${value === o.value ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${label}`} className="absolute inset-0 -z-10 rounded-md bg-background shadow-raised" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A number that counts to its new value: KPI tiles, totals, the savings figure. */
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
      duration: 0.7,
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

/** Countdown ring for undo windows and progress. */
export function Ring({ progress, size = 18, stroke = 2.5, className = "" }: { progress: number; size?: number; stroke?: number; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={`-rotate-90 ${className}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - progress)} strokeLinecap="round" />
    </svg>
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
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30";

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
