// Cumulative cost over the period: HubSpot as a straight line from zero, own CRM starting at the investment.
// The crossover is the payback month; the band after it is the saving. Paths morph when an input changes.
import { motion } from "motion/react";
import { fmtKr, fmtNumber } from "../lib/format";
import type { Result } from "../lib/economics";

const W = 640;
const H = 300;
const PAD = { l: 64, r: 16, t: 16, b: 34 };

/** 1, 2, 2.5 or 5 times a power of ten: axis steps a reader can add up. */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export function CostChart({ r, years }: { r: Result; years: number }) {
  const months = years * 12;
  const max = Math.max(r.hubspot[months]!, r.own[months]!) * 1.08 || 1;
  const x = (m: number) => PAD.l + (m / months) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / max) * (H - PAD.t - PAD.b);
  const line = (vals: number[]) => vals.slice(0, months + 1).map((v, m) => `${m === 0 ? "M" : "L"}${x(m).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const be = r.breakEvenMonth !== null && r.breakEvenMonth <= months ? r.breakEvenMonth : null;
  const savingsPath =
    be !== null
      ? `M${x(be)} ${y(r.own[be]!)} ` +
        r.hubspot
          .slice(be, months + 1)
          .map((v, k) => `L${x(be + k).toFixed(1)} ${y(v).toFixed(1)}`)
          .join(" ") +
        " " +
        r.own
          .slice(be, months + 1)
          .map((v, k) => [x(be + k), y(v)] as const)
          .reverse()
          .map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`)
          .join(" ") +
        " Z"
      : "";
  const step = niceStep(max / 4);
  const ticksY = Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
  const ticksX = Array.from({ length: years + 1 }, (_, i) => i * 12);
  const spring = { type: "spring", stiffness: 140, damping: 22 } as const;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Samlet kostnad over ${years} år: HubSpot ${fmtKr(r.hubspot[months]!, "nb")}, eget CRM ${fmtKr(r.own[months]!, "nb")}`}>
      {ticksY.map((v) => (
        <g key={v}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--border)" />
          <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted-foreground)">
            {v >= 1_000_000 ? `${fmtNumber(v / 1_000_000, "nb", v % 1_000_000 === 0 ? 0 : v % 100_000 === 0 ? 1 : 2)} mill.` : `${fmtNumber(Math.round(v / 1000), "nb")} k`}
          </text>
        </g>
      ))}
      {ticksX.map((m) => (
        <text key={m} x={x(m)} y={H - 12} textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
          {m === 0 ? "start" : `år ${m / 12}`}
        </text>
      ))}
      {be !== null && <motion.path d={savingsPath} fill="var(--success)" fillOpacity="0.12" initial={false} animate={{ d: savingsPath }} transition={spring} />}
      <motion.path d={line(r.hubspot)} fill="none" stroke="var(--chart-3)" strokeWidth="3" strokeLinecap="round" initial={false} animate={{ d: line(r.hubspot) }} transition={spring} />
      <motion.path d={line(r.own)} fill="none" stroke="var(--link)" strokeWidth="3" strokeLinecap="round" initial={false} animate={{ d: line(r.own) }} transition={spring} />
      {be !== null && (
        <motion.g initial={false} animate={{ x: x(be), y: y(r.own[be]!) }} transition={spring}>
          <circle r="6" fill="var(--background)" stroke="var(--foreground)" strokeWidth="2" />
          <text x="0" y="-14" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--foreground)">
            Lønnsomt fra måned {be}
          </text>
        </motion.g>
      )}
      <g fontSize="12" fontWeight="600">
        <text x={W - PAD.r} y={y(r.hubspot[months]!) - 8} textAnchor="end" fill="var(--chart-3)">
          HubSpot
        </text>
        <text x={W - PAD.r} y={y(r.own[months]!) + 18} textAnchor="end" fill="var(--link)">
          Eget CRM
        </text>
      </g>
    </svg>
  );
}
