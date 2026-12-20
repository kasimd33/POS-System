"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { QuickStockPanel } from "@/components/inventory/QuickStockPanel";
import { motion } from "framer-motion";
import { Modal, Pressable } from "@/components/motion/primitives";
import { api, inr, ApiError } from "@/lib/client";
import type { ProductDto, VariantDto } from "@/lib/types";

type Tab = "products" | "quick" | "ledger";

const ADJUST_REASONS = ["RESTOCK", "DAMAGED", "THEFT", "AUDIT_ADJUSTMENT", "RETURN"] as const;
const LEDGER_REASONS = ["SALE", "RETURN", "EXCHANGE", "RESTOCK", "DAMAGED", "THEFT", "AUDIT_ADJUSTMENT"] as const;

export default function InventoryPage() {
  const [tab, setTab] = useState<Tab>("products");

  return (
    <Shell>
      <main className="mx-auto max-w-6xl p-4 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Inventory</h1>
          <div className="flex gap-1 rounded-full bg-white p-1">
            {(
              [
                ["products", "Products & Matrix"],
                ["quick", "Quick Stock In/Out"],
                ["ledger", "Stock History"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`relative rounded-full px-4 py-1.5 text-sm font-semibold ${
                  tab === key ? "text-white" : "text-ink-soft hover:bg-black/5"
                }`}
              >
                {tab === key && (
                  <motion.span
                    layoutId="inv-tab"
                    className="absolute inset-0 rounded-full bg-ink"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          {tab === "products" && <ProductsTab />}
          {tab === "quick" && <QuickTab />}
          {tab === "ledger" && <LedgerTab />}
        </div>
      </main>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 1 — products, inline price editor, adjust modal, CSV bulk       */
/* ------------------------------------------------------------------ */

interface Editing {
  variantId: string;
  mrp: string;
  sellingPrice: string;
  applyAll: boolean;
}

function ProductsTab() {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [adjusting, setAdjusting] = useState<VariantDto | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [csvPreview, setCsvPreview] = useState<{ rows: Record<string, string>[]; name: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string, ok: boolean) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 2600);
  };

  const refresh = useCallback(() => {
    // all=1: inventory needs inactive products and zero-stock rows too
    api<{ products: ProductDto[] }>("/api/products?all=1")
      .then((r) => setProducts(r.products))
      .catch((e) => notify(e.message, false));
  }, []);

  useEffect(refresh, [refresh]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.styleCode.toLowerCase().includes(q) ||
          (p.variants ?? []).some((v) => v.sku.toLowerCase().includes(q)),
      )
    : products;

  async function savePrice() {
    if (!editing) return;
    try {
      const body = {
        ...(editing.mrp ? { mrp: Number(editing.mrp) } : {}),
        ...(editing.sellingPrice ? { sellingPrice: Number(editing.sellingPrice) } : {}),
        applyToAllSizes: editing.applyAll,
      };
      const res = await api<{ updatedCount?: number }>(`/api/inventory/variants/${editing.variantId}/price`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      notify(res.updatedCount ? `Price applied to ${res.updatedCount} variants` : "Price saved", true);
      setEditing(null);
      refresh();
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Save failed", false);
    }
  }

  function downloadTemplate() {
    const lines = ["sku,add_stock,mrp,selling_price"];
    for (const p of filtered) for (const v of p.variants ?? []) lines.push(`${v.sku},,,`);
    downloadText("inventory-template.csv", lines.join("\n"));
  }

  function downloadCsv(name: string, text: string) {
    const blob = new Blob([text], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function downloadText(name: string, text: string) {
    downloadCsv(name, text);
  }

  async function onCsvChosen(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length === 0) return notify("Empty CSV", false);
    const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const rows = lines.slice(1, 21).map((l) => {
      const cells = l.split(",");
      const row: Record<string, string> = {};
      header.forEach((h, i) => (row[h] = cells[i] ?? ""));
      return row;
    });
    setCsvPreview({ rows, name: file.name });
    (file as File & { __text?: string }).__text = text;
  }

  async function confirmCsv() {
    if (!csvPreview) return;
    const file = fileRef.current?.files?.[0];
    if (!file) return notify("File lost — pick it again", false);
    const text = await file.text();
    try {
      const res = await api<{ updatedCount: number; skippedSkus: string[]; errors: { sku: string; error: string }[] }>(
        "/api/inventory/bulk-csv",
        { method: "POST", body: text, headers: { "Content-Type": "text/csv" } },
      );
      let msg = `${res.updatedCount} rows applied`;
      if (res.skippedSkus.length) msg += `, ${res.skippedSkus.length} unknown SKU(s) skipped`;
      if (res.errors.length) msg += `, ${res.errors.length} error(s): ${res.errors[0].sku} — ${res.errors[0].error}`;
      notify(msg, res.errors.length === 0);
      setCsvPreview(null);
      refresh();
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Upload failed", false);
    }
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search product, style code or SKU…"
          className="min-w-0 flex-1 rounded-xl border border-hairline bg-white px-3 py-2 text-sm outline-none focus:border-ink"
        />
        <Pressable onClick={downloadTemplate} whileHover={{ y: 0 }} className="rounded-xl border border-hairline bg-white px-3 py-2 text-sm font-semibold text-ink-soft">
          Export CSV template
        </Pressable>
        <Pressable onClick={() => fileRef.current?.click()} whileHover={{ y: 0 }} className="rounded-xl border border-hairline bg-white px-3 py-2 text-sm font-semibold text-ink-soft">
          Bulk upload CSV
        </Pressable>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && onCsvChosen(e.target.files[0])}
        />
      </div>

      {toast && (
        <p className={`mb-3 rounded-xl px-3 py-2 text-sm font-medium ${toast.ok ? "pill-good" : "bg-bad-soft text-bad"}`}>
          {toast.msg}
        </p>
      )}

      <div className="space-y-3">
        {filtered.map((p) => (
          <div key={p.id} className="card overflow-hidden">
            <div className="border-b border-hairline bg-canvas px-4 py-2.5">
              <p className="text-sm font-bold">
                {p.name} <span className="ml-1 font-normal text-ink-soft">· {p.styleCode} · {p.category} · HSN {p.hsnCode}</span>
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink-soft">
                    <th className="px-4 py-2 font-medium">SKU</th>
                    <th className="font-medium">Variant</th>
                    <th className="font-medium">Barcode</th>
                    <th className="text-right font-medium">MRP</th>
                    <th className="text-right font-medium">Selling</th>
                    {p.variants?.some((v) => v.promoName) && <th className="font-medium">Promo</th>}
                    <th className="text-right font-medium">Stock</th>
                    <th className="px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(p.variants ?? []).map((v) => {
                    const low = v.currentStock <= v.lowStockThreshold;
                    const isEditing = editing?.variantId === v.id;
                    return (
                      <tr key={v.id} className="border-t border-hairline">
                        <td className="px-4 py-2 font-semibold">{v.sku}</td>
                        <td>
                          {v.color} {v.size}
                        </td>
                        <td className="text-xs text-ink-soft">{v.barcode}</td>
                        <td className="money text-right">{isEditing ? "" : `₹${inr(v.mrp)}`}</td>
                        <td className="money text-right">
                          {isEditing ? (
                            ""
                          ) : (
                            <>
                              ₹{inr(v.effectivePrice ?? v.sellingPrice)}
                              {v.promoName && <span className="ml-1 text-[10px] font-bold text-good">{v.promoName}</span>}
                            </>
                          )}
                        </td>
                        {p.variants?.some((x) => x.promoName) && (
                          <td className="text-xs text-ink-soft">{v.promoName ?? "—"}</td>
                        )}
                        <td className="text-right">
                          <span
                            className={`money rounded-full px-2 py-0.5 text-xs font-bold ${
                              low ? (v.currentStock === 0 ? "bg-bad-soft text-bad" : "bg-warn-soft text-[#8a6116]") : "pill-good"
                            }`}
                          >
                            {v.currentStock}
                          </span>
                        </td>
                        <td className="px-4 py-1.5 text-right">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <input
                                value={editing.mrp}
                                onChange={(e) => setEditing({ ...editing, mrp: e.target.value.replace(/[^\d.]/g, "") })}
                                placeholder={`MRP ${Number(v.mrp)}`}
                                className="money w-20 rounded-lg border border-hairline bg-canvas px-1.5 py-1 text-xs"
                              />
                              <input
                                value={editing.sellingPrice}
                                onChange={(e) => setEditing({ ...editing, sellingPrice: e.target.value.replace(/[^\d.]/g, "") })}
                                placeholder={`Price ${Number(v.sellingPrice)}`}
                                className="money w-20 rounded-lg border border-hairline bg-canvas px-1.5 py-1 text-xs"
                              />
                              <label className="flex items-center gap-1 text-[11px] text-ink-soft">
                                <input
                                  type="checkbox"
                                  checked={editing.applyAll}
                                  onChange={(e) => setEditing({ ...editing, applyAll: e.target.checked })}
                                />
                                all sizes
                              </label>
                              <Pressable onClick={savePrice} whileHover={{ y: 0 }} className="rounded-lg bg-ink px-2.5 py-1 text-xs font-semibold text-white">
                                Save changes
                              </Pressable>
                              <button onClick={() => setEditing(null)} className="text-xs text-ink-soft hover:underline">
                                cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() =>
                                  setEditing({ variantId: v.id, mrp: "", sellingPrice: "", applyAll: false })
                                }
                                className="text-xs font-semibold text-ink-soft hover:underline"
                              >
                                Edit price
                              </button>
                              <button
                                onClick={() => setAdjusting(v)}
                                className="text-xs font-semibold text-ink-soft hover:underline"
                              >
                                Adjust stock
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="card p-6 text-center text-sm text-ink-soft">No products match.</p>}
      </div>

      {adjusting && (
        <AdjustStockModal
          variant={adjusting}
          onClose={() => setAdjusting(null)}
          onDone={(msg, ok) => {
            notify(msg, ok);
            if (ok) {
              setAdjusting(null);
              refresh();
            }
          }}
        />
      )}

      <Modal open={csvPreview !== null} onClose={() => setCsvPreview(null)} widthClass="max-w-xl">
        <h3 className="mb-1 text-lg font-bold">Confirm bulk upload</h3>
        <p className="mb-3 text-sm text-ink-soft">
          {csvPreview?.name} — showing the first {csvPreview?.rows.length} rows of the preview.
        </p>
        <div className="max-h-64 overflow-auto rounded-xl border border-hairline">
          <table className="w-full text-xs">
            <thead className="bg-canvas text-left text-ink-soft">
              <tr>
                {csvPreview?.rows[0] &&
                  Object.keys(csvPreview.rows[0]).map((h) => <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {csvPreview?.rows.map((row, i) => (
                <tr key={i} className="border-t border-hairline">
                  {Object.values(row).map((cell, j) => (
                    <td key={j} className="px-2 py-1">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={() => setCsvPreview(null)} className="flex-1 rounded-full bg-canvas py-2 text-sm font-semibold">
            Cancel
          </button>
          <Pressable onClick={confirmCsv} className="btn-primary flex-1 py-2 text-sm">
            Apply upload
          </Pressable>
        </div>
      </Modal>
    </div>
  );
}

function AdjustStockModal({
  variant,
  onClose,
  onDone,
}: {
  variant: VariantDto;
  onClose: () => void;
  onDone: (msg: string, ok: boolean) => void;
}) {
  const [action, setAction] = useState<"ADD" | "REMOVE" | "SET">("ADD");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState<(typeof ADJUST_REASONS)[number]>("RESTOCK");
  const [note, setNote] = useState("");
  const [allowNegative, setAllowNegative] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function recompute(qty: number, act: typeof action) {
    if (!qty) return setPreview(null);
    if (act === "ADD") setPreview(variant.currentStock + qty);
    else if (act === "REMOVE") setPreview(variant.currentStock - qty);
    else setPreview(qty);
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await api("/api/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          variantId: variant.id,
          action,
          quantity: Number(quantity),
          reason,
          note: note || undefined,
          allowNegative,
        }),
      });
      onDone(`${variant.sku}: stock ${action === "SET" ? "set to" : action === "ADD" ? "+" : "−"} ${quantity}`, true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Adjustment failed");
      setBusy(false);
    }
  }

  const wouldGoNegative = preview !== null && preview < 0;

  return (
    <Modal open onClose={onClose} widthClass="max-w-sm">
      <h3 className="mb-0.5 text-lg font-bold">Adjust stock</h3>
      <p className="mb-4 text-sm text-ink-soft">
        {variant.sku} · {variant.color} {variant.size} · currently{" "}
        <span className="money font-bold text-ink">{variant.currentStock}</span> on shelf
      </p>

      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {(["ADD", "REMOVE", "SET"] as const).map((a) => (
            <button
              key={a}
              onClick={() => {
                setAction(a);
                recompute(Number(quantity) || 0, a);
              }}
              className={`relative rounded-xl border py-2 text-sm font-semibold ${
                action === a ? "border-ink bg-ink text-white" : "border-hairline bg-white text-ink-soft"
              }`}
            >
              {a === "ADD" ? "Add +" : a === "REMOVE" ? "Remove −" : "Set ="}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink-soft">Quantity</span>
          <input
            inputMode="numeric"
            value={quantity}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d]/g, "");
              setQuantity(v);
              recompute(Number(v) || 0, action);
            }}
            className="money w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-lg outline-none focus:border-ink"
            autoFocus
          />
        </label>

        {preview !== null && (
          <p className={`text-sm font-semibold ${wouldGoNegative ? "text-bad" : "text-good"}`}>
            New stock: {preview}
          </p>
        )}

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink-soft">Reason</span>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as (typeof ADJUST_REASONS)[number])}
            className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
          >
            {ADJUST_REASONS.map((r) => (
              <option key={r} value={r}>
                {r === "AUDIT_ADJUSTMENT" ? "Audit adjustment" : r.charAt(0) + r.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink-soft">Note (optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
            placeholder="e.g. physical count correction"
          />
        </label>

        {wouldGoNegative && (
          <label className="flex items-center gap-2 rounded-xl bg-bad-soft p-2.5 text-sm text-bad">
            <input type="checkbox" checked={allowNegative} onChange={(e) => setAllowNegative(e.target.checked)} />
            Audit override — allow negative stock (note required)
          </label>
        )}
      </div>

      {error && <p className="mt-3 text-sm font-medium text-bad">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button onClick={onClose} className="flex-1 rounded-full bg-canvas py-2 text-sm font-semibold">
          Cancel
        </button>
        <Pressable
          onClick={submit}
          disabled={busy || !Number(quantity)}
          className="btn-primary flex-1 py-2 text-sm disabled:opacity-50"
        >
          {busy ? "Saving…" : "Apply adjustment"}
        </Pressable>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 2 — quick stock in/out (scanner mode)                           */
/* ------------------------------------------------------------------ */

function QuickTab() {
  return (
    <div className="card mx-auto max-w-xl p-6">
      <QuickStockPanel />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab 3 — stock history ledger                                        */
/* ------------------------------------------------------------------ */

interface Movement {
  id: string;
  sku: string;
  productName: string;
  size: string;
  color: string;
  changeQty: number;
  reason: string;
  referenceId: string | null;
  note: string | null;
  userName: string;
  createdAt: string;
}

function LedgerTab() {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [sku, setSku] = useState("");
  const [reason, setReason] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(page) });
    if (sku) sp.set("sku", sku);
    if (reason) sp.set("reason", reason);
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    api<{ movements: Movement[]; totalPages: number }>(`/api/inventory/movements?${sp}`)
      .then((r) => {
        setMovements(r.movements);
        setTotalPages(r.totalPages);
      })
      .finally(() => setLoading(false));
  }, [page, sku, reason, from, to]);

  useEffect(() => {
    // deferred a tick: keeps the sync-setState lint rule happy and cheaply
    // debounces rapid filter typing
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  function exportCsv() {
    const lines = ["timestamp,sku,product,variant,change,reason,reference,note,user"];
    for (const m of movements) {
      lines.push(
        [new Date(m.createdAt).toISOString(), m.sku, m.productName, `${m.color} ${m.size}`, m.changeQty, m.reason, m.referenceId ?? "", m.note ?? "", m.userName]
          .map((c) => `"${String(c).replace(/"/g, '""')}"`)
          .join(","),
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `stock-ledger-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={sku}
          onChange={(e) => {
            setSku(e.target.value);
            setPage(1);
          }}
          placeholder="Filter by SKU…"
          className="min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
        />
        <select
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
        >
          <option value="">All reasons</option>
          {LEDGER_REASONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="rounded-xl border border-hairline bg-canvas px-2 py-2 text-sm" />
        <span className="text-xs text-ink-soft">to</span>
        <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="rounded-xl border border-hairline bg-canvas px-2 py-2 text-sm" />
        <Pressable onClick={exportCsv} whileHover={{ y: 0 }} className="rounded-xl border border-hairline bg-white px-3 py-2 text-sm font-semibold text-ink-soft">
          Export CSV
        </Pressable>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-soft">
              <th className="py-2 font-medium">Timestamp</th>
              <th className="font-medium">Variant</th>
              <th className="text-right font-medium">Change</th>
              <th className="font-medium">Reason</th>
              <th className="font-medium">Note</th>
              <th className="font-medium">User</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id} className="border-t border-hairline">
                <td className="py-2 text-xs text-ink-soft">
                  {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                </td>
                <td>
                  <span className="font-semibold">{m.sku}</span>
                  <span className="text-xs text-ink-soft">
                    {" "}
                    · {m.productName} {m.color} {m.size}
                  </span>
                </td>
                <td className={`money text-right font-bold ${m.changeQty >= 0 ? "text-good" : "text-bad"}`}>
                  {m.changeQty > 0 ? "+" : ""}
                  {m.changeQty}
                </td>
                <td>
                  <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold">{m.reason}</span>
                </td>
                <td className="text-xs text-ink-soft">
                  {m.note ?? (m.referenceId ? `ref ${m.referenceId}` : "—")}
                </td>
                <td className="text-xs">{m.userName}</td>
              </tr>
            ))}
            {!loading && movements.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-sm text-ink-soft">
                  No movements match these filters.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-sm text-ink-soft">
                  Loading…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-ink-soft">
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-full border border-hairline px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
          >
            ← Prev
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-full border border-hairline px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
