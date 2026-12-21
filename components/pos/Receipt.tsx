"use client";

import { inr } from "@/lib/client";
import { useEffect } from "react";
import { Modal } from "@/components/motion/primitives";
import type { OrderDto, SettingsDto } from "@/lib/types";

/**
 * 80mm thermal receipt. Rendered offscreen inside #receipt-root; printing
 * uses the body.printing-receipt rule in globals.css so nothing else hits
 * the paper.
 */
export function ReceiptView({ order, settings, offline }: { order: OrderDto; settings: SettingsDto; offline?: boolean }) {
  const date = new Date(order.createdAt);
  const gstinLine = settings.gstin ? `GSTIN: ${settings.gstin}` : "";

  return (
    <div id="receipt-root" aria-hidden className="fixed -left-[9999px] top-0">
      <div style={{ textAlign: "center" }}>
        <div style={{ fontWeight: "bold", fontSize: "12pt" }}>{settings.storeName}</div>
        {gstinLine && <div>{gstinLine}</div>}
        <div style={{ fontSize: "9pt" }}>{settings.address}</div>
        {settings.phone && <div style={{ fontSize: "9pt" }}>Ph: {settings.phone}</div>}
      </div>
      <hr />
      <table>
        <tbody>
          <tr>
            <td>Invoice</td>
            <td className="r">{order.invoiceNumber}</td>
          </tr>
          <tr>
            <td>Date</td>
            <td className="r">
              {date.toLocaleDateString("en-IN")} {date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </td>
          </tr>
        </tbody>
      </table>
      <hr />
      <table>
        <thead>
          <tr style={{ fontWeight: "bold" }}>
            <td>Item</td>
            <td>Qty</td>
            <td className="r">Rate</td>
            <td className="r">Amt</td>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.variant.product?.name ?? item.variant.sku}
                <br />
                <span style={{ fontSize: "9pt" }}>
                  {item.variant.color} / {item.variant.size} @{item.taxRate}% GST
                </span>
              </td>
              <td>{item.quantity}</td>
              <td className="r">{inr(item.unitPrice)}</td>
              <td className="r">{inr(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <table>
        <tbody>
          <tr>
            <td>Subtotal</td>
            <td className="r">{inr(order.subtotal)}</td>
          </tr>
          {Number(order.discountTotal) > 0 && (
            <tr>
              <td>Discount</td>
              <td className="r">- {inr(order.discountTotal)}</td>
            </tr>
          )}
          <tr>
            <td>Taxable value</td>
            <td className="r">{inr(Number(order.subtotal) - Number(order.discountTotal) - Number(order.taxTotal))}</td>
          </tr>
          <tr>
            <td>CGST</td>
            <td className="r">{inr(Number(order.taxTotal) / 2)}</td>
          </tr>
          <tr>
            <td>SGST</td>
            <td className="r">{inr(Number(order.taxTotal) - Number(order.taxTotal) / 2)}</td>
          </tr>
          <tr style={{ fontWeight: "bold", fontSize: "11pt" }}>
            <td>TOTAL</td>
            <td className="r">Rs. {inr(order.grandTotal)}</td>
          </tr>
        </tbody>
      </table>
      <hr />
      <table>
        <tbody>
          {order.payments.map((p) => (
            <tr key={p.id}>
              <td>{p.method === "STORE_CREDIT" ? "Store Credit" : p.method}</td>
              <td className="r">{inr(p.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(order.customer?.phone || order.note) && (
        <>
          <hr />
          {order.customer?.phone && <div>Cust: {order.customer.phone}</div>}
          {order.note && <div style={{ fontSize: "9pt" }}>Note: {order.note}</div>}
        </>
      )}
      <hr />
      <div style={{ textAlign: "center", fontSize: "9pt" }}>
        {offline && (
          <div style={{ fontWeight: "bold" }}>
            *** OFFLINE COPY — NOT YET SYNCED ***
          </div>
        )}
        <div>{settings.receiptFooter}</div>
        <div style={{ marginTop: 4 }}>Thank you for shopping with us!</div>
      </div>
    </div>
  );
}

export function ReceiptModal({
  order,
  settings,
  offline,
  onClose,
}: {
  order: OrderDto;
  settings: SettingsDto;
  offline?: boolean;
  onClose: () => void;
}) {
  const waText = encodeURIComponent(
    `${settings.storeName}\nInvoice: ${order.invoiceNumber}\n` +
      order.items
        .map((i) => `${i.variant.product?.name ?? ""} (${i.variant.color} ${i.variant.size}) x${i.quantity} — ₹${inr(i.lineTotal)}`)
        .join("\n") +
      `\nTotal: ₹${inr(order.grandTotal)}\nThank you for shopping with us!`,
  );
  const waLink = order.customer?.phone
    ? `https://wa.me/91${order.customer.phone}?text=${waText}`
    : null;

  // Counter shortcuts: Enter starts the next order, Esc dismisses.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function print() {
    document.body.classList.add("printing-receipt");
    window.print();
    setTimeout(() => document.body.classList.remove("printing-receipt"), 300);
  }

  return (
    <Modal open onClose={onClose} widthClass="max-w-md" showClose={false}>
      <div>
        <div className="text-center">
          <div className="text-3xl">{offline ? "⏳" : "✅"}</div>
          <h2 className="mt-1 text-lg font-semibold">{offline ? "Sale queued offline" : "Sale complete"}</h2>
          <p className="text-sm text-ink-soft">
            {offline ? "Will sync automatically when back online" : `Invoice ${order.invoiceNumber}`}
          </p>
        </div>

        <div className="my-4 max-h-56 overflow-y-auto rounded-lg border border-hairline p-3 text-sm">
          {order.items.map((i) => (
            <div key={i.id} className="flex justify-between py-0.5">
              <span className="truncate">
                {i.variant.product?.name ?? i.variant.sku} · {i.variant.color} {i.variant.size} × {i.quantity}
              </span>
              <span className="money ml-2">₹{inr(i.lineTotal)}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-hairline pt-2 font-semibold">
            <span>Total</span>
            <span className="money">₹{inr(order.grandTotal)}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={print} className="flex-1 rounded-full bg-ink py-2.5 text-sm font-medium text-white">
            Print 80mm
          </button>
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded-lg bg-ink py-2.5 text-center text-sm font-medium text-white hover:opacity-90"
            >
              Send on WhatsApp
            </a>
          )}
          <button onClick={onClose} className="flex-1 rounded-lg bg-canvas py-2.5 text-sm font-medium">
            New sale
          </button>
        </div>
        {!waLink && <p className="mt-2 text-center text-xs text-ink-soft">Attach a customer phone to send the bill on WhatsApp.</p>}
      </div>
    </Modal>
  );
}
