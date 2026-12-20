"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { StaggerItem, StaggerParent, Modal, Pressable } from "@/components/motion/primitives";
import { QuickStockPanel } from "@/components/inventory/QuickStockPanel";
import { api, inr } from "@/lib/client";

interface TodayReport {
  revenue: number;
  orderCount: number;
  itemsSold: number;
  aov: number;
  deltaPct: number | null;
  week: { date?: string; label: string; revenue: number; orders: number }[];
  paymentSplit: { method: string; total: number }[];
  topSellers: { sku: string; productName: string; size: string; color: string; qty: number; value: number }[];
  lowStock: { sku: string; productName: string; size: string; color: string; stock: number; threshold: number }[];
}

interface DeadStock {
  days: number;
  stockValue: number;
  variants: { sku: string; productName: string; category: string; size: string; color: string; stock: number; cost: number }[];
}

// Validated categorical slots (light surface) — fixed assignment by method,
// never re-sorted by value.
const METHOD_COLOR: Record<string, string> = {
  CASH: "#2a78d6",
  UPI: "#eb6834",
  CARD: "#1baf7a",
  STORE_CREDIT: "#eda100",
};

export default function ReportsPage() {
  const [today, setToday] = useState<TodayReport | null>(null);
  const [dead, setDead] = useState<DeadStock | null>(null);
  const [days, setDays] = useState(60);
  const [role, setRole] = useState<string | null>(null);
  const [stockOpen, setStockOpen] = useState(false);
  const [error, setError] = useState("");

  // Dead-stock margin data is manager+ only; cashiers just don't get the section.
  const canSeeDeadStock = role === "ADMIN" || role === "MANAGER";

  useEffect(() => {
    api<{ role: string }>("/api/auth/me").then((m) => setRole(m.role)).catch(() => {});
    api<TodayReport>("/api/reports/today").then(setToday).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!canSeeDeadStock) return;
    api<DeadStock>(`/api/reports/dead-stock?days=${days}`)
      .then(setDead)
      .catch((e) => setError(e.message));
  }, [days, canSeeDeadStock]);

  const splitTotal = today ? today.paymentSplit.reduce((s, p) => s + p.total, 0) : 0;

  return (
    <Shell>
      <main className="mx-auto max-w-6xl space-y-4 p-4 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Analytics</h1>
          {(role === "ADMIN" || role === "MANAGER") && (
            <Pressable
              onClick={() => setStockOpen(true)}
              className="rounded-full border border-hairline bg-white px-4 py-2 text-sm font-semibold text-ink"
            >
              ✎ Modify stock
            </Pressable>
          )}
        </div>
        {error && <p className="rounded-xl bg-bad-soft p-3 text-sm font-medium text-bad">{error}</p>}

        {!today && !error && <DashboardSkeleton />}

        {today && (
          <>
            {/* Hero + KPI row */}
            <StaggerParent className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StaggerItem className="col-span-2 rounded-2xl bg-ink p-5 text-white lg:col-span-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-white/60">Today&apos;s sales</p>
                  {today.deltaPct !== null && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        today.deltaPct >= 0 ? "pill-good" : "bg-bad-soft text-bad"
                      }`}
                    >
                      {today.deltaPct >= 0 ? "+" : ""}
                      {today.deltaPct.toFixed(1)}% vs yest.
                    </span>
                  )}
                </div>
                <p className="mt-1 text-3xl font-bold">₹{inr(today.revenue)}</p>
                <div className="mt-3 opacity-90">
                  <Sparkline data={today.week} stroke="#ffffff" height={40} />
                </div>
              </StaggerItem>
              <StaggerItem><Stat label="Bills today" value={String(today.orderCount)} /></StaggerItem>
              <StaggerItem><Stat label="Items sold" value={String(today.itemsSold)} /></StaggerItem>
              <StaggerItem><Stat label="Avg bill value" value={`₹${inr(today.aov)}`} /></StaggerItem>
            </StaggerParent>

            <StaggerParent className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* 7-day trend */}
              <StaggerItem><section className="card h-full p-5">
                <h2 className="text-sm font-bold">Revenue · last 7 days</h2>
                <p className="text-xs text-ink-soft">Hover a day for the exact figure</p>
                <div className="mt-3">
                  <RevenueChart data={today.week} />
                </div>
                <table className="mt-2 w-full text-xs text-ink-soft">
                  <tbody>
                    {today.week.map((d) => (
                      <tr key={d.label + (d.date ?? "")} className="border-t border-hairline">
                        <td className="py-1 font-semibold">{d.label}</td>
                        <td className="money text-right">₹{inr(d.revenue)}</td>
                        <td className="text-right">{d.orders} bill{d.orders === 1 ? "" : "s"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section></StaggerItem>

              <div className="space-y-3">
                {/* Payment mix — stacked bar + legend with visible values */}
                <section className="card p-5">
                  <h2 className="text-sm font-bold">Payment mix today</h2>
                  <div className="mt-3 flex h-4 w-full overflow-hidden rounded-full bg-canvas">
                    {today.paymentSplit.map((p) => (
                      <div
                        key={p.method}
                        title={`${p.method} ₹${inr(p.total)}`}
                        style={{
                          width: `${Math.max(0, (p.total / Math.max(1, splitTotal)) * 100)}%`,
                          background: METHOD_COLOR[p.method] ?? "#6b6a65",
                          marginRight: 2,
                        }}
                        className="last:mr-0"
                      />
                    ))}
                  </div>
                  <ul className="mt-3 space-y-1.5">
                    {today.paymentSplit.map((p) => (
                      <li key={p.method} className="flex items-center gap-2 text-sm">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: METHOD_COLOR[p.method] ?? "#6b6a65" }}
                        />
                        <span className="font-semibold">{p.method === "STORE_CREDIT" ? "Store credit" : p.method}</span>
                        <span className="money ml-auto text-ink-soft">₹{inr(p.total)}</span>
                        <span className="w-12 text-right text-xs text-ink-soft">
                          {splitTotal > 0 ? Math.round((p.total / splitTotal) * 100) : 0}%
                        </span>
                      </li>
                    ))}
                    {today.paymentSplit.length === 0 && (
                      <li className="text-sm text-ink-soft">No payments yet today.</li>
                    )}
                  </ul>
                </section>

                {/* Top sellers */}
                <section className="card p-5">
                  <h2 className="text-sm font-bold">Top sellers today</h2>
                  <table className="mt-2 w-full text-sm">
                    <tbody>
                      {today.topSellers.map((t) => (
                        <tr key={t.sku} className="border-t border-hairline">
                          <td className="py-1.5">
                            {t.productName}{" "}
                            <span className="text-xs text-ink-soft">
                              {t.color} {t.size}
                            </span>
                          </td>
                          <td className="text-right">
                            <span className="pill-good px-2 py-0.5 text-xs font-bold">× {t.qty}</span>
                          </td>
                          <td className="money w-24 text-right font-semibold">₹{inr(t.value)}</td>
                        </tr>
                      ))}
                      {today.topSellers.length === 0 && (
                        <tr>
                          <td className="py-2 text-sm text-ink-soft">Nothing sold yet today.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </section>
              </div>
            </StaggerParent>

            {/* Low stock */}
            <section className="card p-5">
              <h2 className="text-sm font-bold">Low stock — reorder soon</h2>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-ink-soft">
                      <th className="py-1.5 font-medium">SKU</th>
                      <th className="font-medium">Product</th>
                      <th className="font-medium">Variant</th>
                      <th className="text-right font-medium">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {today.lowStock.map((v) => (
                      <tr key={v.sku} className="border-t border-hairline">
                        <td className="py-1.5 font-semibold">{v.sku}</td>
                        <td>{v.productName}</td>
                        <td>
                          {v.color} {v.size}
                        </td>
                        <td className={`money text-right font-bold ${v.stock === 0 ? "text-bad" : "text-[#8a6116]"}`}>
                          {v.stock} / {v.threshold}
                        </td>
                      </tr>
                    ))}
                    {today.lowStock.length === 0 && (
                      <tr>
                        <td className="py-2 text-sm text-ink-soft" colSpan={4}>
                          All variants are above their reorder threshold.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* Dead stock */}
        {canSeeDeadStock && (
        <section className="card p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold">Dead stock — no sales in the window</h2>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="rounded-full border border-hairline bg-white px-3 py-1.5 text-sm font-semibold"
            >
              {[30, 45, 60, 90].map((d) => (
                <option key={d} value={d}>
                  Last {d} days
                </option>
              ))}
            </select>
          </div>
          {dead && (
            <>
              <p className="mb-2 text-sm text-ink-soft">
                {dead.variants.length} variants sitting unsold ·{" "}
                <span className="font-semibold text-ink">₹{inr(dead.stockValue)}</span> of retail value locked up
              </p>
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white">
                    <tr className="text-left text-xs text-ink-soft">
                      <th className="py-1.5 font-medium">SKU</th>
                      <th className="font-medium">Product</th>
                      <th className="font-medium">Variant</th>
                      <th className="text-right font-medium">Stock</th>
                      <th className="text-right font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dead.variants.map((v) => (
                      <tr key={v.sku} className="border-t border-hairline">
                        <td className="py-1.5 font-semibold">{v.sku}</td>
                        <td>{v.productName}</td>
                        <td>
                          {v.color} {v.size}
                        </td>
                        <td className="money text-right">{v.stock}</td>
                        <td className="money text-right font-semibold">₹{inr(v.cost)}</td>
                      </tr>
                    ))}
                    {dead.variants.length === 0 && (
                      <tr>
                        <td className="py-2 text-sm text-ink-soft" colSpan={5}>
                          Everything in stock has sold at least once in the window.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
        )}
        <Modal open={stockOpen} onClose={() => setStockOpen(false)} widthClass="max-w-xl">
          <h2 className="mb-0.5 text-lg font-bold">Modify stock</h2>
          <p className="mb-4 text-sm text-ink-soft">
            Scan or look up a garment, then apply a signed quantity. Every change is written to the stock ledger under
            your name.
          </p>
          <QuickStockPanel compact />
        </Modal>
      </main>
    </Shell>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-white" style={{ animationDelay: `${i * 90}ms` }} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-2xl bg-white" />
        <div className="h-72 animate-pulse rounded-2xl bg-white" style={{ animationDelay: "120ms" }} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium text-ink-soft">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}
