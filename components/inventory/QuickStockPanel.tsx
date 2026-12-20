"use client";

import { useCallback, useRef, useState } from "react";
import { useBarcodeScanner } from "@/components/useBarcodeScanner";
import { Pressable } from "@/components/motion/primitives";
import { api, ApiError } from "@/lib/client";
import type { VariantDto } from "@/lib/types";

export const ADJUST_REASONS = ["RESTOCK", "DAMAGED", "THEFT", "AUDIT_ADJUSTMENT", "RETURN"] as const;

/**
 * Scan-or-type stock modification, shared by the Inventory tab and the
 * dashboard's Modify Stock section. Applies through /api/inventory/adjust,
 * so every change lands in the ledger with the acting user attached.
 */
export function QuickStockPanel({ compact = false }: { compact?: boolean }) {
  const [code, setCode] = useState("");
  const [variant, setVariant] = useState<VariantDto | null>(null);
  const [qtyInput, setQtyInput] = useState("+10");
  const [reason, setReason] = useState<(typeof ADJUST_REASONS)[number]>("RESTOCK");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [priceMrp, setPriceMrp] = useState("");
  const [priceSell, setPriceSell] = useState("");
  const [priceAll, setPriceAll] = useState(false);
  const [priceBusy, setPriceBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const notify = (msg: string, ok: boolean) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 2600);
  };

  const loadVariant = useCallback(async (scanned: string) => {
    try {
      const { variant } = await api<{ variant: VariantDto }>(`/api/variants/scan/${encodeURIComponent(scanned)}`);
      setVariant(variant);
      setQtyInput("+10");
      setPriceMrp(String(Number(variant.mrp)));
      setPriceSell(String(Number(variant.effectivePrice ?? variant.sellingPrice)));
      setPriceAll(false);
      return variant;
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Scan failed", false);
      return null;
    }
  }, []);

  useBarcodeScanner((c) => loadVariant(c));

  async function apply() {
    if (!variant) return;
    const raw = qtyInput.trim();
    const match = raw.match(/^([+-])(\d+)$/) ?? (raw.match(/^(\d+)$/) ? (["", "+", raw] as unknown as RegExpMatchArray) : null);
    if (!match) return notify("Type +10, -1 or a plain count", false);
    const sign = match[1] || "+";
    const amount = parseInt(match[2], 10);
    if (!amount) return notify("Quantity must be non-zero", false);

    setBusy(true);
    try {
      const res = await api<{ variant: { currentStock: number } }>("/api/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          variantId: variant.id,
          action: sign === "+" ? "ADD" : "REMOVE",
          quantity: amount,
          reason,
          note: note || undefined,
        }),
      });
      setVariant({ ...variant, currentStock: res.variant.currentStock });
      notify(`${variant.sku} → ${res.variant.currentStock} on shelf`, true);
      setQtyInput("+10");
      inputRef.current?.focus();
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Adjustment failed", false);
    } finally {
      setBusy(false);
    }
  }

  async function savePrice() {
    if (!variant) return;
    const mrp = parseFloat(priceMrp);
    const sell = parseFloat(priceSell);
    if (!Number.isFinite(mrp) || mrp <= 0 || !Number.isFinite(sell) || sell <= 0) {
      return notify("MRP and selling price must be positive numbers", false);
    }
    if (sell > mrp) return notify("Selling price cannot exceed MRP", false);

    setPriceBusy(true);
    try {
      const res = await api<{ updatedCount?: number }>(`/api/inventory/variants/${variant.id}/price`, {
        method: "PATCH",
        body: JSON.stringify({ mrp, sellingPrice: sell, applyToAllSizes: priceAll }),
      });
      setVariant({
        ...variant,
        mrp: mrp.toFixed(2),
        sellingPrice: sell.toFixed(2),
        effectivePrice: sell.toFixed(2),
        promoName: null,
      });
      notify(
        res.updatedCount
          ? `Price applied to ${res.updatedCount} variants of this style`
          : `${variant.sku} price saved`,
        true,
      );
    } catch (e) {
      notify(e instanceof ApiError ? e.message : "Price update failed", false);
    } finally {
      setPriceBusy(false);
    }
  }

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-ink-soft">
        Scan a garment barcode (or type SKU / barcode + Enter)
      </label>
      <input
        ref={inputRef}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && code.trim()) {
            loadVariant(code.trim()).then(() => setCode(""));
          }
        }}
        className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-base outline-none focus:border-ink"
        placeholder="Scan now…"
        autoFocus
      />

      {variant && (
        <div className="mt-4 rounded-2xl border border-hairline p-4">
          <div className="flex items-baseline justify-between">
            <p className="font-bold">
              {variant.product?.name}{" "}
              <span className="font-normal text-ink-soft">
                · {variant.color} {variant.size}
              </span>
            </p>
            <span className="money text-2xl font-bold">{variant.currentStock}</span>
          </div>
          <p className="text-xs text-ink-soft">{variant.sku}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value.replace(/[^\d+-]/g, ""))}
              onKeyDown={(e) => e.key === "Enter" && !busy && apply()}
              className="money w-24 rounded-xl border border-hairline bg-canvas px-3 py-2 text-center text-lg font-bold outline-none focus:border-ink"
              placeholder="+10"
            />
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as (typeof ADJUST_REASONS)[number])}
              className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
            >
              {ADJUST_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r === "AUDIT_ADJUSTMENT" ? "Audit adjustment" : r.charAt(0) + r.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
            {!compact && (
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note (optional)"
                className="min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
              />
            )}
            <Pressable onClick={apply} disabled={busy} className="btn-primary px-4 py-2 text-sm disabled:opacity-50">
              Apply
            </Pressable>
          </div>

          <div className="mt-3 border-t border-hairline pt-3">
            <p className="mb-2 text-xs font-semibold text-ink-soft">Alter price</p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs text-ink-soft">
                MRP ₹
                <input
                  value={priceMrp}
                  onChange={(e) => setPriceMrp(e.target.value.replace(/[^\d.]/g, ""))}
                  className="money ml-1 w-20 rounded-lg border border-hairline bg-canvas px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-ink-soft">
                Sell ₹
                <input
                  value={priceSell}
                  onChange={(e) => setPriceSell(e.target.value.replace(/[^\d.]/g, ""))}
                  className="money ml-1 w-20 rounded-lg border border-hairline bg-canvas px-2 py-1.5 text-sm"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                <input type="checkbox" checked={priceAll} onChange={(e) => setPriceAll(e.target.checked)} />
                apply to all sizes of this style
              </label>
              <Pressable
                onClick={savePrice}
                disabled={priceBusy}
                className="rounded-full border border-hairline px-3.5 py-1.5 text-sm font-semibold text-ink hover:bg-black/5 disabled:opacity-50"
              >
                {priceBusy ? "Saving…" : "Save price"}
              </Pressable>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <p className={`mt-4 rounded-xl px-3 py-2 text-sm font-medium ${toast.ok ? "pill-good" : "bg-bad-soft text-bad"}`}>
          {toast.msg}
        </p>
      )}

      <p className="mt-4 text-xs text-ink-soft">
        Type quantities with a sign: <strong>+10</strong> adds ten pieces, <strong>-1</strong> removes one. Negative
        results need the audit override from the Inventory → Products tab.
      </p>
    </div>
  );
}
