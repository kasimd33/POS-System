"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, inr } from "@/lib/client";
import type { ProductDto } from "@/lib/types";

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [printRequest, setPrintRequest] = useState(0);

  const refresh = useCallback(() => {
    api<{ products: ProductDto[] }>("/api/products")
      .then((r) => setProducts(r.products))
      .catch(() => {});
  }, []);

  useEffect(refresh, [refresh]);

  function toggle(sku: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(sku)) next.delete(sku);
      else next.add(sku);
      return next;
    });
  }

  return (
    <Shell>
      <main className="mx-auto max-w-5xl p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Catalog</h1>
          <div className="flex gap-2">
            <button
              disabled={selected.size === 0}
              onClick={() => setPrintRequest((n) => n + 1)}
              className="rounded-xl border border-hairline px-3 py-2 text-sm font-medium disabled:opacity-40"
            >
              Print tags ({selected.size})
            </button>
            <button
              onClick={() => setShowForm(true)}
              className="rounded-xl bg-ink px-3 py-2 text-sm font-medium text-white"
            >
              New style
            </button>
          </div>
        </div>

        <ul className="mt-4 space-y-2">
          {products.map((p) => (
            <li key={p.id} className="rounded-xl border border-hairline bg-white">
              <button
                onClick={() => setExpanded(expanded === p.id ? null : p.id)}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <div className="flex-1">
                  <p className="font-medium">
                    {p.name}{" "}
                    <span className="text-sm font-normal text-ink-soft">
                      · {p.styleCode} · {p.category} · HSN {p.hsnCode}
                    </span>
                  </p>
                  <p className="text-xs text-ink-soft">
                    MRP ₹{inr(p.baseMrp)} · sells at ₹{inr(p.basePrice)} · {(p.variants ?? []).length} variants
                  </p>
                </div>
                <span className="text-ink-soft">{expanded === p.id ? "▾" : "▸"}</span>
              </button>

              {expanded === p.id && (
                <div className="border-t border-hairline p-3">
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2">
                    {(p.variants ?? []).map((v) => (
                      <label key={v.id} className="flex items-center gap-2 rounded-xl border border-hairline px-2.5 py-2 text-sm">
                        <input type="checkbox" checked={selected.has(v.sku)} onChange={() => toggle(v.sku)} />
                        <span className="flex-1">
                          <span className="font-medium">
                            {v.color} {v.size}
                          </span>
                          <span className="block text-xs text-ink-soft">
                            {v.sku} · {v.barcode}
                          </span>
                        </span>
                        <span className={`text-xs font-medium ${v.currentStock <= v.lowStockThreshold ? "text-[#8a6116]" : "text-ink-soft"}`}>
                          {v.currentStock}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        {showForm && (
          <MatrixForm
            onClose={() => setShowForm(false)}
            onCreated={() => {
              setShowForm(false);
              refresh();
            }}
          />
        )}

        {/* Hang-tag sheet renders invisibly and prints via body.printing-tags. */}
        <TagSheet products={products} selectedSkus={selected} printRequest={printRequest} />
      </main>
    </Shell>
  );
}

const COMMON_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

function MatrixForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    name: "",
    category: "",
    brand: "Vastra",
    styleCode: "",
    hsnCode: "6109",
    baseMrp: "",
    basePrice: "",
    taxRateOverride: "",
  });
  const [sizes, setSizes] = useState<string[]>(["S", "M", "L", "XL"]);
  const [colors, setColors] = useState("");
  const [stockPerVariant, setStockPerVariant] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function toggleSize(s: string) {
    setSizes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  async function create() {
    setBusy(true);
    setError("");
    try {
      const res = await api<{ variantCount: number }>("/api/products/matrix", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          brand: form.brand,
          styleCode: form.styleCode.toUpperCase(),
          hsnCode: form.hsnCode,
          baseMrp: Number(form.baseMrp),
          basePrice: Number(form.basePrice),
          taxRateOverride: form.taxRateOverride ? Number(form.taxRateOverride) : null,
          sizes,
          colors: colors.split(",").map((c) => c.trim()).filter(Boolean),
          stockPerVariant,
        }),
      });
      alert(`Created ${res.variantCount} variants`);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create style");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <h2 className="text-lg font-semibold">New garment style</h2>
        <p className="text-sm text-ink-soft">Every size × colour combination gets its own SKU and barcode.</p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="Style name">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} autoFocus />
          </Field>
          <Field label="Category">
            <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls} placeholder="T-Shirts" />
          </Field>
          <Field label="Brand">
            <input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Style code (short, unique)">
            <input
              value={form.styleCode}
              onChange={(e) => setForm({ ...form, styleCode: e.target.value.toUpperCase() })}
              className={inputCls}
              placeholder="OCT"
            />
          </Field>
          <Field label="HSN code">
            <input value={form.hsnCode} onChange={(e) => setForm({ ...form, hsnCode: e.target.value })} className={inputCls} />
          </Field>
          <Field label="GST rate override (blank = slab by price)">
            <input
              value={form.taxRateOverride}
              onChange={(e) => setForm({ ...form, taxRateOverride: e.target.value.replace(/[^\d.]/g, "") })}
              className={inputCls}
              placeholder="5 or 12"
            />
          </Field>
          <Field label="MRP (₹, tax inclusive)">
            <input value={form.baseMrp} onChange={(e) => setForm({ ...form, baseMrp: e.target.value.replace(/[^\d.]/g, "") })} className={inputCls} />
          </Field>
          <Field label="Selling price (₹, tax inclusive)">
            <input value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value.replace(/[^\d.]/g, "") })} className={inputCls} />
          </Field>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-sm font-medium text-ink-soft">Sizes</p>
          <div className="flex flex-wrap gap-1.5">
            {COMMON_SIZES.map((s) => (
              <button
                key={s}
                onClick={() => toggleSize(s)}
                className={`rounded-xl border px-3 py-1.5 text-sm font-medium ${
                  sizes.includes(s) ? "border-ink bg-ink text-white" : "border-hairline"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="Colours (comma separated)">
            <input value={colors} onChange={(e) => setColors(e.target.value)} className={inputCls} placeholder="Black, White, Navy" />
          </Field>
          <Field label="Opening stock per variant">
            <input
              inputMode="numeric"
              value={stockPerVariant || ""}
              onChange={(e) => setStockPerVariant(Number(e.target.value.replace(/\D/g, "")) || 0)}
              className={inputCls}
              placeholder="0"
            />
          </Field>
        </div>

        {sizes.length > 0 && colors.trim() && (
          <p className="mt-3 text-sm text-ink-soft">
            Will create <strong>{sizes.length * colors.split(",").filter((c) => c.trim()).length} variants</strong>
          </p>
        )}
        {error && <p className="mt-3 text-sm text-bad">{error}</p>}

        <div className="mt-5 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl bg-canvas py-2.5 text-sm font-medium">
            Cancel
          </button>
          <button
            onClick={create}
            disabled={busy || !form.name || !form.category || !form.styleCode || !form.baseMrp || !form.basePrice || sizes.length === 0 || !colors.trim()}
            className="flex-[2] rounded-xl bg-ink py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Creating…" : "Create style & variants"}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-xl border border-hairline px-3 py-2 text-sm outline-none focus:border-ink";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-ink-soft">{label}</span>
      {children}
    </label>
  );
}

function TagSheet({
  products,
  selectedSkus,
  printRequest,
}: {
  products: ProductDto[];
  selectedSkus: Set<string>;
  printRequest: number;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  const tags = products.flatMap((p) =>
    (p.variants ?? [])
      .filter((v) => selectedSkus.has(v.sku))
      .map((v) => ({ p, v })),
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (tags.length === 0 || !sheetRef.current) {
        setReady(false);
        return;
      }
      const JsBarcode = (await import("jsbarcode")).default;
      sheetRef.current.querySelectorAll("svg[data-barcode]").forEach((el) => {
        const code = el.getAttribute("data-barcode")!;
        try {
          JsBarcode(el, code, { format: "CODE128", height: 30, fontSize: 10, margin: 2 });
        } catch {
          // keep the sheet alive if one code renders badly
        }
      });
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [tags.length]);

  // Barcodes render whenever the selection changes, but the print dialog
  // only opens on an explicit request from the toolbar button.
  useEffect(() => {
    if (printRequest === 0 || !ready) return;
    const cls = "printing-tags";
    document.body.classList.add(cls);
    window.print();
    const done = () => document.body.classList.remove(cls);
    window.addEventListener("afterprint", done, { once: true });
    setTimeout(done, 2000);
  }, [printRequest, ready]);

  if (tags.length === 0) return null;

  return (
    <div id="tag-sheet" ref={sheetRef} className="fixed -left-[9999px] top-0 flex flex-wrap gap-3">
      {tags.map(({ p, v }) => (
        <div key={v.sku} className="garment-tag">
          <div className="flex justify-between">
            <strong>{p.brand}</strong>
            <span>{v.size}</span>
          </div>
          <div>
            {p.name} · {v.color}
          </div>
          <div className="flex justify-between font-semibold">
            <span>MRP ₹{inr(v.mrp)}</span>
            <span>(incl. of all taxes)</span>
          </div>
          <svg data-barcode={v.barcode} />
          <div className="text-[7pt]">{v.sku}</div>
        </div>
      ))}
    </div>
  );
}
