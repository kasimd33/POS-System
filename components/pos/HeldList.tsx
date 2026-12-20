"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE } from "@/components/motion/primitives";
import { useCart, type CartLine } from "@/lib/cart";
import { api, inr } from "@/lib/client";
import type { OrderDto } from "@/lib/types";

/** Side drawer listing parked carts so the counter can juggle customers. */
export function HeldList({ open, onClose, onResumed }: { open: boolean; onClose: () => void; onResumed: (msg: string) => void }) {
  const [held, setHeld] = useState<OrderDto[]>([]);

  async function refresh() {
    const res = await api<{ orders: OrderDto[] }>("/api/orders?status=HELD");
    setHeld(res.orders);
  }

  useEffect(() => {
    // setHeld fires only after the fetch resolves; the sync-call heuristic
    // can't see through the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) refresh().catch(() => {});
  }, [open]);

  async function resume(order: OrderDto) {
    const lines: CartLine[] = order.items.map((i) => ({
      variantId: i.variantId,
      sku: i.variant.sku,
      productName: i.variant.product?.name ?? i.variant.sku,
      size: i.variant.size,
      color: i.variant.color,
      unitMrp: Number(i.unitMrp),
      unitPrice: Number(i.unitPrice),
      taxRate: i.taxRate,
      qty: i.quantity,
      discount: Number(i.discountAmount),
    }));
    useCart.getState().loadLines(lines, order.customer ? { phone: order.customer.phone, name: order.customer.name ?? undefined } : undefined);
    await api(`/api/orders/${order.id}`, { method: "DELETE" });
    onResumed(`Resumed cart ${order.invoiceNumber}`);
    onClose();
  }

  return (
    <AnimatePresence>
    {open && (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <motion.aside
        className="w-96 overflow-y-auto bg-white p-4 shadow-2xl"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.3, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Parked carts</h2>
          <button onClick={onClose} className="text-ink-soft hover:text-ink">
            ✕
          </button>
        </div>
        {held.length === 0 ? (
          <p className="text-sm text-ink-soft">No carts are parked right now.</p>
        ) : (
          <ul className="space-y-2">
            {held.map((h) => (
              <li key={h.id} className="rounded-xl border border-hairline p-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{h.customer?.name ?? h.customer?.phone ?? "Walk-in"}</span>
                  <span className="money text-sm">₹{inr(h.grandTotal)}</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {h.items.length} item{h.items.length === 1 ? "" : "s"}
                  {h.note ? ` · ${h.note}` : ""} · parked{" "}
                  {new Date(h.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </p>
                <button
                  onClick={() => resume(h)}
                  className="mt-2 h-11 w-full rounded-full bg-ink text-sm font-semibold text-white"
                >
                  Resume
                </button>
              </li>
            ))}
          </ul>
        )}
      </motion.aside>
    </div>
    )}
    </AnimatePresence>
  );
}
