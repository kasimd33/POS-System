"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Modal, staggerChild, staggerParent } from "@/components/motion/primitives";
import { api } from "@/lib/client";
import { useCart } from "@/lib/cart";
import type { ProductDto, SettingsDto, VariantDto } from "@/lib/types";

interface Props {
  settings: SettingsDto;
}

// Deterministic swatch per colour name; unknown names fall back to a
// hashed muted tone so every garment still gets a consistent dot.
const SWATCHES: Record<string, string> = {
  black: "#16161a", white: "#ffffff", navy: "#1e3a5f", maroon: "#7f1d1d",
  teal: "#0f766e", ivory: "#f3ecdc", indigo: "#3730a3", olive: "#6b7f3a",
  sky: "#7dd3fc", charcoal: "#374151", beige: "#d4c5a9", sage: "#9caf88",
  sand: "#d9c8a9", red: "#b91c1c", grey: "#9ca3af", gray: "#9ca3af",
};
function swatchFor(color: string): { bg: string; ring: boolean } {
  const key = color.trim().toLowerCase();
  if (SWATCHES[key]) return { bg: SWATCHES[key], ring: key === "white" || key === "ivory" };
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const hues = [15, 45, 90, 150, 200, 260, 320];
  return { bg: `hsl(${hues[h % hues.length]} 32% 55%)`, ring: false };
}

function StockBadge({ stock, threshold }: { stock: number; threshold: number }) {
  const tone =
    stock === 0
      ? "bg-[#fde8e8] text-bad"
      : stock <= threshold
        ? "bg-warn-soft text-[#8a6116]"
        : "bg-canvas text-ink-soft";
  return <span className={`money rounded-full px-1.5 py-0.5 text-[10px] font-bold ${tone}`}>{stock}</span>;
}

function taxRateFor(variant: VariantDto, settings: SettingsDto): number {
  const chargeable = Number(variant.effectivePrice ?? variant.sellingPrice);
  return (
    variant.product?.taxRateOverride ??
    (chargeable <= settings.apparelGstThreshold ? settings.gstLowRate : settings.gstHighRate)
  );
}

export function CatalogPane({ settings }: Props) {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [picker, setPicker] = useState<ProductDto | null>(null);

  useEffect(() => {
    api<{ products: ProductDto[] }>("/api/products")
      .then((res) => {
        setProducts(res.products);
        setCategories(["All", ...new Set(res.products.map((p) => p.category))]);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const q = query.trim();
      if (!q) {
        api<{ products: ProductDto[] }>("/api/products").then((res) => setProducts(res.products)).catch(() => {});
        return;
      }
      api<{ products: ProductDto[] }>(`/api/products?q=${encodeURIComponent(q)}`)
        .then((res) => setProducts(res.products))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const filtered = useMemo(
    () => (category === "All" ? products : products.filter((p) => p.category === category)),
    [products, category],
  );

  return (
    <section className="ml-4 mt-3 flex h-full flex-col">
      <div className="pb-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Scan barcode or search styles…"
          className="w-full rounded-2xl border border-hairline bg-white px-4 py-3 text-[15px] outline-none focus:border-ink"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
                category === c ? "text-white" : "bg-white text-ink-soft hover:bg-black/5"
              }`}
            >
              {category === c && (
                <motion.span
                  layoutId="cat-pill"
                  className="absolute inset-0 rounded-full bg-ink"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">{c}</span>
            </button>
          ))}
        </div>
      </div>

      <motion.div
        className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(210px,1fr))] content-start gap-2 overflow-y-auto pb-4 pr-1"
        variants={staggerParent}
        initial="hidden"
        animate="show"
        key={category + query}
      >
        {filtered.map((p) => {
          const totalStock = (p.variants ?? []).reduce((s, v) => s + v.currentStock, 0);
          return (
            <motion.button
              key={p.id}
              variants={staggerChild}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setPicker(p)}
              className="card flex flex-col p-3 text-left"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold leading-snug">{p.name}</span>
                <StockBadge stock={totalStock} threshold={3} />
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
                {p.styleCode} · ₹{Number(p.basePrice)}
              </span>
              <span className="mt-auto flex items-center gap-1.5 pt-2">
                {[...new Set((p.variants ?? []).map((v) => v.color))].slice(0, 5).map((c) => {
                  const sw = swatchFor(c);
                  return (
                    <span
                      key={c}
                      title={c}
                      className={`inline-block h-3.5 w-3.5 rounded-full ${sw.ring ? "ring-1 ring-hairline" : ""}`}
                      style={{ background: sw.bg }}
                    />
                  );
                })}
                {(p.variants ?? []).length > 5 && (
                  <span className="text-[10px] text-ink-soft">+{(p.variants ?? []).length - 5} colours</span>
                )}
              </span>
            </motion.button>
          );
        })}
        {filtered.length === 0 && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="col-span-full p-6 text-center text-sm text-ink-soft"
          >
            Nothing matches. Scans still work even when search comes up empty.
          </motion.p>
        )}
      </motion.div>

      <VariantPickerModal product={picker} settings={settings} onClose={() => setPicker(null)} open={picker !== null} />
    </section>
  );
}

function VariantPickerModal({
  product,
  settings,
  onClose,
  open,
}: {
  product: ProductDto | null;
  settings: SettingsDto;
  onClose: () => void;
  open: boolean;
}) {
  const byColor = useMemo(() => {
    const map = new Map<string, VariantDto[]>();
    for (const v of product?.variants ?? []) {
      if (!map.has(v.color)) map.set(v.color, []);
      map.get(v.color)!.push(v);
    }
    return map;
  }, [product]);

  return (
    <Modal open={open && product !== null} onClose={onClose} widthClass="max-w-md" showClose={false}>
      {product && (
        <>
        <div className="mb-3 flex items-baseline justify-between">
          <div>
            <h2 className="text-base font-bold">{product.name}</h2>
            <p className="text-xs text-ink-soft">One tap adds to the bill</p>
          </div>
          <button onClick={onClose} className="text-ink-soft hover:text-ink">
            ✕
          </button>
        </div>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto">
          {[...byColor.entries()].map(([color, variants]) => (
            <div key={color}>
              <p className="mb-1.5 text-sm font-semibold text-ink-soft">{color}</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const price = Number(v.effectivePrice ?? v.sellingPrice);
                  const promo = v.promoName != null;
                  return (
                  <motion.button
                    key={v.id}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.94 }}
                    disabled={v.currentStock <= 0}
                    title={v.currentStock > 0 ? `${v.currentStock} in stock · ${v.sku}` : "Out of stock"}
                    onClick={() => {
                      useCart.getState().addVariant({
                        id: v.id,
                        sku: v.sku,
                        size: v.size,
                        color: v.color,
                        sellingPrice: v.effectivePrice ?? v.sellingPrice,
                        mrp: v.mrp,
                        taxRate: taxRateFor(v, settings),
                        productName: product.name,
                      });
                      onClose();
                    }}
                    className={`flex h-11 min-w-16 flex-col items-center justify-center rounded-xl border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                      promo ? "border-good/40 bg-[#f4fbf7]" : "border-hairline bg-white"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      {v.size}
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${v.currentStock === 0 ? "bg-bad-soft text-bad" : v.currentStock <= v.lowStockThreshold ? "bg-warn-soft text-[#8a6116]" : "pill-good"}`}>
                        {v.currentStock}
                      </span>
                    </span>
                    <span className={`text-[10px] font-medium ${promo ? "text-good" : "text-ink-soft"}`}>
                      ₹{price}{promo ? " sale" : ""}
                    </span>
                  </motion.button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        </>
      )}
    </Modal>
  );
}
