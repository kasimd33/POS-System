"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE, Modal, Pressable } from "@/components/motion/primitives";
import { useCart, totalsOf } from "@/lib/cart";
import { api, inr } from "@/lib/client";
import type { CustomerDto, OrderDto } from "@/lib/types";

interface Props {
  onCheckout: () => void;
  onHeld: (msg: string, ok: boolean) => void;
  onOpenHeld: () => void;
  heldCount: number;
  onHeldClosed: () => void;
  shiftOpen: boolean;
}

export function CartPane({ onCheckout, onHeld, onOpenHeld, heldCount, onHeldClosed, shiftOpen }: Props) {
  const { lines, phone, cartDiscount, setQty, setLineDiscount, removeLine, setCustomer, setCartDiscount, clear } =
    useCart();
  const totals = totalsOf(lines, cartDiscount);
  const [customer, setCustomerState] = useState<CustomerDto | null>(null);
  const [phoneInput, setPhoneInput] = useState(phone);
  const [showHold, setShowHold] = useState(false);
  const [holdNote, setHoldNote] = useState("");

  async function lookupPhone() {
    if (!/^\d{10}$/.test(phoneInput)) return;
    try {
      const { customer } = await api<{ customer: CustomerDto | null }>(
        `/api/customers/lookup?phone=${phoneInput}`,
      );
      if (customer) {
        setCustomerState(customer);
        setCustomer(customer.phone, customer.name ?? undefined, customer.id, Number(customer.storeCreditBalance));
      } else {
        setCustomerState(null);
        setCustomer(phoneInput);
      }
    } catch {
      setCustomer(phoneInput);
    }
  }

  async function holdCart() {
    try {
      const payload = {
        hold: true,
        phone: /^\d{10}$/.test(phoneInput) ? phoneInput : undefined,
        items: lines.map((l) => ({ variantId: l.variantId, quantity: l.qty, discount: l.discount })),
        note: holdNote || undefined,
        payments: [{ method: "CASH", amount: 1 }], // ignored for held carts but keeps the schema happy
      };
      await api<{ order: OrderDto }>("/api/orders", { method: "POST", body: JSON.stringify(payload) });
      clear();
      setPhoneInput("");
      setCustomerState(null);
      setShowHold(false);
      setHoldNote("");
      onHeld("Cart parked", true);
      onHeldClosed();
    } catch (err) {
      onHeld(err instanceof Error ? err.message : "Could not park cart", false);
    }
  }

  return (
    <section className="card mr-4 mb-4 mt-3 flex h-full flex-col overflow-hidden">
      <div className="border-b border-hairline p-3">
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-ink-soft">
              Customer phone
            </span>
            <input
              inputMode="numeric"
              aria-label="Customer phone"
              value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
            onBlur={lookupPhone}
            onKeyDown={(e) => e.key === "Enter" && lookupPhone()}
              placeholder="10 digits"
              className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm outline-none focus:border-ink"
            />
          </label>
          <Pressable
            onClick={onOpenHeld}
            className="relative whitespace-nowrap rounded-xl border border-hairline px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5"
          >
            Parked
            {heldCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-white">
                {heldCount}
              </span>
            )}
          </Pressable>
        </div>
        {customer && (
          <p className="mt-1.5 text-xs text-ink-soft">
            {customer.name ?? "New customer"} · Store credit{" "}
            <span className="money font-semibold text-good">₹{inr(customer.storeCreditBalance)}</span>
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {lines.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-ink-soft">
            Scan a garment or tap a style to start a bill.
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            <AnimatePresence initial={false}>
            {lines.map((l) => {
              const lineNet = l.unitPrice * l.qty - l.discount;
              return (
                <motion.li
                  key={l.variantId}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: EASE }}
                  className="flex items-start gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{l.productName}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-soft">
                      <span className="rounded-full bg-canvas px-2 py-0.5 font-semibold">{l.color}</span>
                      <span className="rounded-full bg-canvas px-2 py-0.5 font-semibold">{l.size}</span>
                      <span>{l.sku}</span>
                      <span className="pill-good px-1.5 py-0.5 text-[10px] font-bold">GST {l.taxRate}%</span>
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex items-center rounded-full border border-hairline">
                        <button
                          aria-label="Decrease quantity"
                          className="flex h-11 w-11 items-center justify-center text-base"
                          onClick={() => setQty(l.variantId, l.qty - 1)}
                        >
                          −
                        </button>
                        <span className="money w-7 text-center text-sm font-semibold">{l.qty}</span>
                        <button
                          aria-label="Increase quantity"
                          className="flex h-11 w-11 items-center justify-center text-base"
                          onClick={() => setQty(l.variantId, l.qty + 1)}
                        >
                          +
                        </button>
                      </div>
                      <label className="flex items-center gap-1 text-xs text-ink-soft">
                        Disc ₹
                        <input
                          type="number"
                          min={0}
                          value={l.discount || ""}
                          placeholder="0"
                          onChange={(e) => setLineDiscount(l.variantId, Number(e.target.value) || 0)}
                          className="money w-16 rounded-lg border border-hairline bg-canvas px-1.5 py-0.5 text-xs"
                        />
                      </label>
                      <button
                        aria-label={`Remove ${l.productName} ${l.size}`}
                        onClick={() => removeLine(l.variantId)}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft hover:bg-bad-soft hover:text-bad"
                        title="Remove line"
                      >
                        🗑
                      </button>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="money text-sm font-bold">₹{inr(lineNet)}</p>
                    <p className="text-xs text-ink-soft">₹{inr(l.unitPrice)} ea</p>
                    {l.discount > 0 && (
                      <span className="pill-good mt-0.5 inline-block px-1.5 py-0.5 text-[10px] font-bold">
                        −₹{inr(l.discount)}
                      </span>
                    )}
                  </div>
                </motion.li>
              );
            })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {lines.length > 0 && (
        <div className="border-t border-hairline">
          <div className="flex items-center justify-between px-3 py-1.5 text-sm">
            <label className="flex items-center gap-1 text-ink-soft">
              Bill discount ₹
              <input
                type="number"
                min={0}
                value={cartDiscount || ""}
                placeholder="0"
                onChange={(e) => setCartDiscount(Number(e.target.value) || 0)}
                className="money w-20 rounded-lg border border-hairline bg-canvas px-1.5 py-1 text-sm"
              />
            </label>
            <button onClick={() => setShowHold(true)} className="text-sm font-semibold text-ink-soft hover:underline">
              Hold cart
            </button>
          </div>

          <div className="mx-3 mb-1.5 rounded-xl bg-canvas px-2.5 py-1.5 text-[13px]">
            <Row label="Subtotal" value={`₹${inr(totals.gross)}`} />
            {(totals.lineDiscounts > 0 || cartDiscount > 0) && (
              <Row label="Discounts" value={`− ₹${inr(totals.lineDiscounts + totals.cartShare.reduce((s, v) => s + v, 0))}`} />
            )}
            <Row label="Taxable value" value={`₹${inr(totals.taxable)}`} />
            <Row label="CGST" value={`₹${inr(totals.cgst)}`} />
            <Row label="SGST" value={`₹${inr(totals.sgst)}`} />
            <div className="mt-1 flex items-center justify-between border-t border-hairline pt-1 text-[15px] font-bold">
              <span>Total</span>
              <span className="money">₹{inr(totals.grand)}</span>
            </div>
          </div>

          <div className="px-3 pb-3">
            <Pressable
              onClick={onCheckout}
              disabled={!shiftOpen}
              className="btn-primary w-full py-3 text-[15px] disabled:opacity-50"
            >
              Complete sale · ₹{inr(totals.grand)}
            </Pressable>
            {!shiftOpen && (
              <p className="mt-1.5 text-center text-xs font-semibold text-[#8a6116]">
                Shift closed — open the register to bill.
              </p>
            )}
          </div>
        </div>
      )}

      <Modal open={showHold} onClose={() => setShowHold(false)} widthClass="max-w-sm">
          <div>
            <h3 className="mb-1 text-lg font-bold">Park this cart</h3>
            <p className="mb-3 text-sm text-ink-soft">Stock stays on the shelf until the sale completes.</p>
            <input
              value={holdNote}
              onChange={(e) => setHoldNote(e.target.value)}
              placeholder="e.g. trying another size"
              className="mb-4 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm"
              autoFocus
            />
            <div className="flex gap-2">
              <button onClick={() => setShowHold(false)} className="flex-1 rounded-full bg-canvas py-2 text-sm font-semibold">
                Cancel
              </button>
              <Pressable onClick={holdCart} className="btn-primary flex-1 py-2 text-sm">
                Park cart
              </Pressable>
            </div>
          </div>
      </Modal>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-[1px] text-ink-soft">
      <span>{label}</span>
      <span className="money">{value}</span>
    </div>
  );
}
