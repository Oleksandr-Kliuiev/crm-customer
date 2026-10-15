// Fjord contour lines behind the dark hero: generated (not hand-drawn path data), drawn twice side by side so the
// slow drift loops seamlessly. Decorative only.
import { useMemo } from "react";

const W = 1600;
const H = 720;

function contourPaths(): string[] {
  const paths: string[] = [];
  for (let i = 0; i < 16; i++) {
    const base = 40 + i * 44;
    const a = 18 + (i % 5) * 7;
    const f1 = (2 * Math.PI) / (W / (1 + (i % 3)));
    const f2 = (2 * Math.PI) / (W / (3 + (i % 4)));
    const p1 = i * 0.7;
    const p2 = i * 1.9;
    let d = "";
    for (let x = 0; x <= W; x += 20) {
      // Whole periods over W keep the left and right edges equal, so two copies join without a seam.
      const y = base + a * Math.sin(x * f1 + p1) + (a / 2.4) * Math.sin(x * f2 + p2);
      d += `${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)}`;
    }
    paths.push(d);
  }
  return paths;
}

export function Contours() {
  const paths = useMemo(contourPaths, []);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="contour-drift flex h-full w-[200%]">
        {[0, 1].map((copy) => (
          <svg key={copy} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-1/2">
            {paths.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="var(--night-line)" strokeWidth={i % 4 === 0 ? 1.4 : 0.8} opacity={i % 4 === 0 ? 0.9 : 0.55} />
            ))}
          </svg>
        ))}
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_75%_35%,transparent,var(--night)_85%)]" />
    </div>
  );
}
