"use client";

interface Point {
  label: string;
  revenue: number;
}

/**
 * Tiny single-series trend line for the hero card. No axes, no legend —
 * the card title names the series; the chart only shows shape.
 */
export function Sparkline({ data, stroke, height = 44 }: { data: Point[]; stroke: string; height?: number }) {
  const width = 120;
  const max = Math.max(...data.map((d) => d.revenue), 1);
  const step = data.length > 1 ? width / (data.length - 1) : width;
  const pts = data.map((d, i) => [i * step, height - 6 - (d.revenue / max) * (height - 12)] as const);
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden>
      <path d={path} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {pts.length > 0 && (
        <circle
          cx={pts[pts.length - 1][0]}
          cy={pts[pts.length - 1][1]}
          r="3.5"
          fill={stroke}
          stroke="var(--color-ink)"
          strokeWidth="2"
        />
      )}
    </svg>
  );
}
