"use client";

import { useState } from "react";
import { Shell } from "@/components/Shell";
import { api, inr } from "@/lib/client";
import type { OrderDto, SettingsDto, VariantDto } from "@/lib/types";
import { useEffect } from "react";

interface Plan {
  itemId: string;
  quantity: number;
  swapTo: string | null;
}

export default function ExchangePage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<OrderDto[]>([]);
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [extra, setExtra] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState<SettingsDto | null>(null);

  useEffect(() => {
    api<{ settings: SettingsDto }>("/api/settings").then((r) => setSettings(r.settings)).catch(() => {});
  }, []);

  async function search() {
    setError("");
    setOrder(null);
    setResult(null);
    if (!query.trim()) return;
    const res = await api<{ orders: OrderDto[] }>(`/api/orders?q=${encodeURIComponent(query.trim())}`);
    setResults(res.orders.filter((o) => o.status === "COMPLETED" || o.status === "EXCHANGED"));
  }

  function pick(o: OrderDto) {
    setOrder(o);
    setResults([]);
    setPlans({});
    setExtra(0);
  }

  function setPlan(itemId: string, patch: Partial<Plan>) {
    setPlans((prev) => ({
      ...prev,
      [itemId]: { itemId, quantity: prev[itemId]?.quantity ?? 1, swapTo: prev[itemId]?.swapTo ?? null, ...patch },
    }));
  }

  async function submit() {
    if (!order) return;
    setError("");
    const active = Object.values(plans).filter((p) => p.quantity > 0);
    try {
      const payload = {
        returns: active.filter((p) => !p.swapTo).map((p) => ({ itemId: p.itemId, quantity: p.quantity })),
        swaps: active.filter((p) => p.swapTo).map((p) => ({ itemId: p.itemId, quantity: p.quantity, toVariantId: p.swapTo! })),
        extraPayments:
          extra > 0 ? [{ method: "CASH" as const, amount: extra }] : [],
      };
      const res = await api<{ order: OrderDto; storeCreditIssued: number }>(
        `/api/orders/${order.id}/exchange`,
        { method: "POST", body: JSON.stringify(payload) },
      );
      setResult(
        `Done. New invoice ${res.order.invoiceNumber}` +
          (res.storeCreditIssued > 0 ? ` · store credit ₹${inr(res.storeCreditIssued)} issued to the customer.` : "."),
      );
      setOrder(null);
      setPlans({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exchange failed");
    }
  }

  // Replacement picker: scan or type a barcode/SKU per line.
  async function resolveSwap(itemId: string, code: string) {
    if (!code.trim()) return;
    try {
      const { variant } = await api<{ variant: VariantDto }>(`/api/variants/scan/${encodeURIComponent(code.trim())}`);
      setPlan(itemId, { swapTo: variant.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Replacement not found");
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-4xl p-6">
        <h1 className="text-xl font-semibold">Returns & exchanges</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Look up an invoice by number or phone{settings ? ` · window ${settings.returnWindowDays} days` : ""} ·
          manager approval required.
        </p>

        <div className="mt-4 flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && search()}
            placeholder="INV-2026-00012 or 9812345670"
            className="flex-1 rounded-xl border border-hairline px-3 py-2 text-sm"
          />
          <button onClick={search} className="rounded-xl bg-ink px-4 py-2 text-sm font-medium text-white">
            Find invoice
          </button>
        </div>

        {results.length > 0 && (
          <ul className="mt-4 space-y-2">
            {results.map((o) => (
              <li key={o.id}>
                <button
                  onClick={() => pick(o)}
                  className="w-full rounded-xl border border-hairline p-3 text-left hover:border-ink"
                >
                  <div className="flex justify-between text-sm font-medium">
                    <span>
                      {o.invoiceNumber} · {o.customer ? `${o.customer.name ?? ""} ${o.customer.phone}` : "Walk-in"}
                    </span>
                    <span className="money">₹{inr(o.grandTotal)}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {new Date(o.createdAt).toLocaleDateString("en-IN")} · {o.items.length} lines · {o.status}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}

        {order && (
          <div className="mt-6 rounded-2xl border border-hairline bg-white p-4">
            <h2 className="text-base font-semibold">{order.invoiceNumber}</h2>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-xs text-ink-soft">
                  <th className="py-1.5">Item</th>
                  <th>Paid</th>
                  <th>Return qty</th>
                  <th>Swap to (barcode/SKU)</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((i) => {
                  const left = i.quantity - i.returnedQty;
                  const plan = plans[i.id];
                  return (
                    <tr key={i.id} className="border-b border-hairline">
                      <td className="py-2">
                        {i.variant.product?.name ?? i.variant.sku}
                        <span className="text-xs text-ink-soft">
                          {" "}
                          · {i.variant.color} {i.variant.size}
                        </span>
                        {left === 0 && <span className="ml-1 text-xs text-ink-soft">(fully returned)</span>}
                      </td>
                      <td className="money">₹{inr(Number(i.lineTotal) / i.quantity)}</td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          max={left}
                          value={plan?.quantity ?? 0}
                          disabled={left === 0}
                          onChange={(e) => setPlan(i.id, { quantity: Math.min(Number(e.target.value) || 0, left) })}
                          className="money w-16 rounded border border-hairline px-1.5 py-1 text-sm disabled:text-black/25"
                        />
                      </td>
                      <td>
                        <input
                          defaultValue={plan?.swapTo ? "✓ selected" : ""}
                          placeholder="scan or leave blank for refund"
                          onBlur={(e) => resolveSwap(i.id, e.target.value)}
                          className="w-52 rounded border border-hairline px-2 py-1 text-sm"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-4 flex items-center justify-between">
              <label className="text-sm text-ink-soft">
                Customer pays extra ₹
                <input
                  type="number"
                  min={0}
                  value={extra || ""}
                  onChange={(e) => setExtra(Number(e.target.value) || 0)}
                  className="money ml-2 w-24 rounded border border-hairline px-2 py-1 text-sm"
                />
              </label>
              <button
                onClick={submit}
                className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Process exchange
              </button>
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              Any balance in the customer&apos;s favour is issued as store credit. Refunds of cash happen only at
              manager discretion outside this screen.
            </p>
          </div>
        )}

        {result && <p className="mt-4 rounded-xl pill-good p-3 text-sm text-good">{result}</p>}
        {error && <p className="mt-4 rounded-xl bg-bad-soft p-3 text-sm text-bad">{error}</p>}
      </main>
    </Shell>
  );
}
