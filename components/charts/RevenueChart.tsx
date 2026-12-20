"use client";

import { useState } from "react";
import { inr } from "@/lib/client";

interface Point {
  label: string;
  revenue: number;
  orders: number;
}

const W = 560;
const H = 200;
const PAD = { top: 14, right: 14, bottom: 26, left: 44 };

function niceCeil(v: number) {
  if (v <= 0) return 1;
  const exp = Math.floor(Math.log10(v));
  const base = Math.pow(10, exp);
  return Math.ceil(v / base) * base;
}

/**
 * Single-series revenue line for the last 7 days. Blue series hue on the
 * white card; hover shows a crosshair + tooltip; values also live in the
 * day rows under the chart, so no point relies on color alone.
 */
export function RevenueChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const max = niceCeil(Math.max(...data.map((d) => d.revenue), 1));
  const step = data.length > 1 ? innerW / (data.length - 1) : innerW;
  const pts = data.map((d, i) => ({
    x: PAD.left + i * step,
    y: PAD.top + innerH - (d.revenue / max) * innerH,
    ...d,
  }));
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f));

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * W;
          const idx = Math.round((x - PAD.left) / step);
          setHover(Math.max(0, Math.min(data.length - 1, idx)));
        }}
      >
        {ticks.map((t) => {
          const y = PAD.top + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--color-hairline)" strokeWidth="1" />
              <text x={PAD.left - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--color-ink-soft)">
                {t >= 1000 ? `${t / 1000}K` : t}
              </text>
            </g>
          );
        })}

        <path d={`${path} L${pts[pts.length - 1]?.x},${PAD.top + innerH} L${pts[0]?.x},${PAD.top + innerH} Z`} fill="var(--color-chart-line)" opacity="0.1" />
        <path d={path} fill="none" stroke="var(--color-chart-line)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

        {pts.map((p, i) => (
          <g key={i}>
            {i === pts.length - 1 && <circle cx={p.x} cy={p.y} r="4" fill="var(--color-chart-line)" stroke="#fff" strokeWidth="2" />}
            {hover === i && <circle cx={p.x} cy={p.y} r="4.5" fill="var(--color-chart-line)" stroke="#fff" strokeWidth="2" />}
            <text x={p.x} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--color-ink-soft)">
              {p.label}
            </text>
          </g>
        ))}

        {hover !== null && pts[hover] && (
          <line x1={pts[hover].x} x2={pts[hover].x} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--color-ink-soft)" strokeWidth="1" />
        )}
      </svg>

      {hover !== null && pts[hover] && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-xs text-white shadow-lg"
          style={{ left: `${((pts[hover].x) / W) * 100}%`, top: 0 }}
        >
          <p className="font-semibold">{pts[hover].label}</p>
          <p className="money">₹{inr(pts[hover].revenue)}</p>
          <p className="text-white/60">{pts[hover].orders} bill{pts[hover].orders === 1 ? "" : "s"}</p>
        </div>
      )}
    </div>
  );
}
