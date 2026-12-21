"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE, Modal, Pressable } from "@/components/motion/primitives";
import QRCode from "qrcode";
import { useCart, totalsOf } from "@/lib/cart";
import { api, inr } from "@/lib/client";
import { offlineDb } from "@/lib/offline-db";
import type { OrderDto, PaymentDto, SettingsDto } from "@/lib/types";

interface PaymentRow {
  method: "CASH" | "UPI" | "CARD" | "STORE_CREDIT";
  amount: number;
  referenceId?: string;
}

interface Props {
  settings: SettingsDto;
  customerCredit: number;
  onClose: () => void;
  onCompleted: (order: OrderDto, offline: boolean) => void;
  open: boolean;
}

const METHODS: PaymentRow["method"][] = ["CASH", "UPI", "CARD", "STORE_CREDIT"];

export function CheckoutModal({ settings, customerCredit, onClose, onCompleted, open }: Props) {
  const { lines, phone, customerId, cartDiscount, clear } = useCart();
  const totals = totalsOf(lines, cartDiscount);
  const [rows, setRows] = useState<PaymentRow[]>([{ method: "CASH", amount: totals.grand }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [upiQr, setUpiQr] = useState<string | null>(null);

  const paid = rows.reduce((s, r) => s + (r.amount || 0), 0);
  const remaining = Math.max(0, totals.grand - paid);
  const change = Math.max(0, paid - totals.grand);
  const canComplete = paid >= totals.grand - 0.001 && rows.every((r) => r.amount > 0);

  function addRow(method: PaymentRow["method"]) {
    setRows((prev) => [...prev, { method, amount: Math.max(0, totals.grand - paid) }]);
  }

  async function showUpiQr(rowIdx: number) {
    const row = rows[rowIdx];
    const uri =
      `upi://pay?pa=${encodeURIComponent(settings.upiId)}` +
      `&pn=${encodeURIComponent(settings.storeName)}` +
      `&am=${row.amount.toFixed(2)}&cu=INR` +
      `&tn=${encodeURIComponent("BSmart POS bill")}`;
    setUpiQr(await QRCode.toDataURL(uri, { margin: 1, width: 220 }));
  }

  async function complete() {
    setBusy(true);
    setError("");
    const payload = {
      phone: /^\d{10}$/.test(phone) ? phone : undefined,
      customerId: customerId ?? undefined,
      items: lines.map((l) => ({ variantId: l.variantId, quantity: l.qty, discount: l.discount })),
      cartDiscount,
      payments: rows.map((r) => ({
        method: r.method,
        amount: Number(r.amount.toFixed(2)),
        referenceId: r.referenceId,
      })),
    };

    try {
      let order: OrderDto;
      let offline = false;
      try {
        const res = await api<{ order: OrderDto }>("/api/orders", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        order = res.order;
      } catch (err) {
        // Network down mid-sale: queue the bill and keep the counter moving.
        if (!navigator.onLine) {
          const localRefId = crypto.randomUUID();
          await offlineDb.outbox.put({
            localRefId,
            payload: { ...payload, localRefId },
            createdAt: new Date(),
            attempts: 0,
          });
          order = offlineReceipt(localRefId, payload, lines, totals);
          offline = true;
        } else {
          throw err;
        }
      }
      clear();
      onCompleted(order, offline);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setBusy(false);
    }
  }

  const upiRows = useMemo(() => rows.map((r, i) => ({ r, i })).filter((x) => x.r.method === "UPI"), [rows]);

  return (
    <Modal open={open} onClose={onClose} widthClass="max-w-lg" showClose={false}>
      <div>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Take payment</h2>
          <span className="money text-xl font-bold text-good">₹{inr(totals.grand)}</span>
        </div>

        <div className="space-y-2">
          <AnimatePresence initial={false}>
          {rows.map((row, i) => (
            <motion.div
              key={i}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE }}
              className="flex items-center gap-2 rounded-lg border border-hairline p-2"
            >
              <select
                value={row.method}
                onChange={(e) =>
                  setRows((prev) => prev.map((r, j) => (j === i ? { ...r, method: e.target.value as PaymentRow["method"] } : r)))
                }
                className="h-11 rounded-md border border-hairline px-2 py-1.5 text-sm"
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m === "STORE_CREDIT" ? "Store credit" : m}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                inputMode="decimal"
                value={row.amount || ""}
                onChange={(e) =>
                  setRows((prev) => prev.map((r, j) => (j === i ? { ...r, amount: Number(e.target.value) || 0 } : r)))
                }
                className="money h-11 w-28 rounded-md border border-hairline px-2 py-1.5 text-sm"
              />
              {row.method === "CARD" && (
                <input
                  value={row.referenceId ?? ""}
                  onChange={(e) =>
                    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, referenceId: e.target.value } : r)))
                  }
                  placeholder="Terminal ref #"
                  className="min-w-0 flex-1 rounded-md border border-hairline px-2 py-1.5 text-sm"
                />
              )}
              {row.method === "UPI" && (
                <button
                  onClick={() => showUpiQr(i)}
                  className="h-11 rounded-md bg-canvas px-3 text-xs font-semibold text-ink"
                >
                  Show QR
                </button>
              )}
              {row.method === "STORE_CREDIT" && (
                <span className="text-xs text-ink-soft">Available ₹{inr(customerCredit)}</span>
              )}
              {rows.length > 1 && (
                <button
                  onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
                  className="text-ink-soft hover:text-red-500"
                >
                  ✕
                </button>
              )}
            </motion.div>
          ))}
          </AnimatePresence>
        </div>

        {upiRows.some(({ i }) => rows[i] && upiQr) && upiQr && (
          <div className="mt-3 flex flex-col items-center rounded-lg border border-hairline p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={upiQr} alt="UPI QR code" width={220} height={220} />
            <p className="mt-2 text-xs text-ink-soft">Ask the customer to scan with any UPI app · {settings.upiId}</p>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {METHODS.filter((m) => !rows.some((r) => r.method === m)).map((m) => (
            <Pressable
              key={m}
              onClick={() => addRow(m)}
              whileHover={{ y: 0 }}
              className="rounded-full bg-canvas px-3 py-1 text-xs font-medium text-ink-soft hover:bg-black/5"
            >
              + Split with {m === "STORE_CREDIT" ? "store credit" : m}
            </Pressable>
          ))}
        </div>

        <div className="mt-4 rounded-lg bg-canvas p-3 text-sm">
          <div className="flex justify-between text-ink-soft">
            <span>Paid</span>
            <span className="money">₹{inr(paid)}</span>
          </div>
          {remaining > 0 && (
            <div className="flex justify-between font-medium text-[#8a6116]">
              <span>Balance due</span>
              <span className="money">₹{inr(remaining)}</span>
            </div>
          )}
          {change > 0 && (
            <div className="flex justify-between font-medium text-ink">
              <span>Change to return</span>
              <span className="money">₹{inr(change)}</span>
            </div>
          )}
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="h-11 flex-1 rounded-full bg-canvas text-sm font-medium">
            Back
          </button>
          <Pressable
            onClick={complete}
            disabled={!canComplete || busy}
            className="flex-[2] rounded-full bg-ink py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy
              ? "Saving…"
              : remaining > 0
                ? `₹${inr(remaining)} remaining in split tender`
                : "Complete sale"}
          </Pressable>
        </div>
      </div>
    </Modal>
  );
}

function offlineReceipt(
  localRefId: string,
  payload: Record<string, unknown>,
  lines: ReturnType<typeof useCart.getState>["lines"],
  totals: ReturnType<typeof totalsOf>,
): OrderDto {
  // A placeholder invoice number keeps the offline copy printable; the
  // server assigns the real sequential number when the queue replays.
  const items: OrderItemLike[] = lines.map((l) => ({
    id: localRefId,
    variantId: l.variantId,
    quantity: l.qty,
    returnedQty: 0,
    unitMrp: String(l.unitMrp),
    unitPrice: String(l.unitPrice),
    discountAmount: String(l.discount),
    taxRate: l.taxRate,
    taxAmount: "0",
    lineTotal: String(l.unitPrice * l.qty - l.discount),
    variant: {
      id: l.variantId,
      sku: l.sku,
      barcode: "",
      size: l.size,
      color: l.color,
      mrp: String(l.unitMrp),
      sellingPrice: String(l.unitPrice),
      currentStock: 0,
      lowStockThreshold: 0,
      product: { name: l.productName } as OrderDto["items"][number]["variant"]["product"],
    },
  }));
  return {
    id: localRefId,
    invoiceNumber: "OFFLINE-PENDING",
    status: "COMPLETED",
    subtotal: String(totals.gross),
    discountTotal: String(totals.lineDiscounts + totals.cartShare.reduce((s, v) => s + v, 0)),
    taxTotal: String(totals.tax),
    grandTotal: String(totals.grand),
    note: null,
    parentOrderId: null,
    createdAt: new Date().toISOString(),
    customer: null,
    items,
    payments: (payload.payments as PaymentDto[]) ?? [],
  };
}

type OrderItemLike = OrderDto["items"][number];
