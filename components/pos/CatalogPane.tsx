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
        className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(160px,1fr))] content-start gap-2 overflow-y-auto pb-4 pr-1"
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
              <span className="text-sm font-semibold leading-snug">{p.name}</span>
              <span className="mt-0.5 text-xs text-ink-soft">
                {p.styleCode} · ₹{Number(p.basePrice)}
              </span>
              <span className="mt-auto pt-2 text-xs font-semibold text-ink-soft">{totalStock} in stock</span>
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
    <Modal open={open && product !== null} onClose={onClose} widthClass="max-w-md">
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
