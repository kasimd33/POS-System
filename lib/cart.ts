"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { offlineDb } from "./offline-db";

export interface CartLine {
  variantId: string;
  sku: string;
  productName: string;
  size: string;
  color: string;
  unitMrp: number;
  unitPrice: number;
  taxRate: number;
  qty: number;
  discount: number;
}

export interface HeldCart {
  id: string;
  invoiceNumber: string;
  note: string | null;
  createdAt: string;
  lines: CartLine[];
  phone?: string;
  customerName?: string;
}

/** Set when the scanner wedge added a line; that line skips its entry
 * animation so rapid scanning feels instantaneous. Cleared after render. */
export const scanFlash = { id: null as string | null };

interface CartState {
  lines: CartLine[];
  phone: string;
  customerName: string;
  customerId: string | null;
  customerCredit: number;
  cartDiscount: number;
  addVariant: (v: {
    id: string;
    sku: string;
    size: string;
    color: string;
    sellingPrice: number | string;
    mrp: number | string;
    taxRate: number;
    productName: string;
  }, via?: "scan") => void;
  setQty: (variantId: string, qty: number) => void;
  setLineDiscount: (variantId: string, discount: number) => void;
  removeLine: (variantId: string) => void;
  setCustomer: (phone: string, name?: string, id?: string | null, credit?: number) => void;
  setCartDiscount: (amount: number) => void;
  clear: () => void;
  loadLines: (lines: CartLine[], customer?: { phone?: string; name?: string; id?: string | null }) => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      phone: "",
      customerName: "",
      customerId: null,
      customerCredit: 0,
      cartDiscount: 0,
      addVariant: (v, via?: "scan") =>
        set((state) => {
          scanFlash.id = via === "scan" ? v.id : null;
          const existing = state.lines.find((l) => l.variantId === v.id);
          if (existing) {
            return {
              lines: state.lines.map((l) =>
                l.variantId === v.id ? { ...l, qty: l.qty + 1 } : l,
              ),
            };
          }
          return {
            lines: [
              ...state.lines,
              {
                variantId: v.id,
                sku: v.sku,
                productName: v.productName,
                size: v.size,
                color: v.color,
                unitMrp: Number(v.mrp),
                unitPrice: Number(v.sellingPrice),
                taxRate: v.taxRate,
                qty: 1,
                discount: 0,
              },
            ],
          };
        }),
      setQty: (variantId, qty) =>
        set((state) => ({
          lines:
            qty <= 0
              ? state.lines.filter((l) => l.variantId !== variantId)
              : state.lines.map((l) => (l.variantId === variantId ? { ...l, qty } : l)),
        })),
      setLineDiscount: (variantId, discount) =>
        set((state) => ({
          lines: state.lines.map((l) =>
            l.variantId === variantId ? { ...l, discount: Math.max(0, discount) } : l,
          ),
        })),
      removeLine: (variantId) =>
        set((state) => ({ lines: state.lines.filter((l) => l.variantId !== variantId) })),
      setCustomer: (phone, name, id, credit) =>
        set({ phone, customerName: name ?? "", customerId: id ?? null, customerCredit: credit ?? 0 }),
      setCartDiscount: (amount) => set({ cartDiscount: Math.max(0, amount) }),
      clear: () =>
        set({ lines: [], phone: "", customerName: "", customerId: null, customerCredit: 0, cartDiscount: 0 }),
      loadLines: (
        lines,
        customer?: { phone?: string; name?: string; id?: string | null; credit?: number },
      ) =>
        set({
          lines,
          phone: customer?.phone ?? "",
          customerName: customer?.name ?? "",
          customerId: customer?.id ?? null,
          customerCredit: customer?.credit ?? 0,
          cartDiscount: 0,
        }),
    }),
    {
      name: "bsmart-cart",
      storage: createJSONStorage(() => {
        // Cart survives page reloads via IndexedDB so a refresh at the
        // counter never loses a half-built bill.
        return {
          getItem: async (name: string) => {
            const row = await offlineDb.table("kv").get(name).catch(() => undefined);
            return row?.value ?? null;
          },
          setItem: async (name: string, value: unknown) => {
            await offlineDb.table("kv").put({ key: name, value });
          },
          removeItem: async (name: string) => {
            await offlineDb.table("kv").delete(name);
          },
        };
      }),
    },
  ),
);

export interface CartTotals {
  gross: number;
  lineDiscounts: number;
  cartShare: number[];
  net: number;
  tax: number;
  taxable: number;
  grand: number;
  cgst: number;
  sgst: number;
}

/** Client-side mirror of the server's GST math — display only; the
 * server recomputes everything at order time. */
export function totalsOf(lines: CartLine[], cartDiscount: number): CartTotals {
  const gross = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const lineDiscounts = lines.reduce((s, l) => s + l.discount, 0);
  const nets = lines.map((l) => Math.max(0, l.unitPrice * l.qty - l.discount));
  const netSum = nets.reduce((s, n) => s + n, 0);

  // Spread the cart discount proportionally, remainder on the last line.
  const capped = Math.min(cartDiscount, netSum);
  const share: number[] = [];
  let allocated = 0;
  nets.forEach((n, i) => {
    const s = i === nets.length - 1 && nets.length > 0 ? capped - allocated : (n * capped) / (netSum || 1);
    allocated += s;
    share.push(s);
  });

  let tax = 0;
  let taxable = 0;
  lines.forEach((l, i) => {
    const lineNet = nets[i] - share[i];
    const t = lineNet - lineNet / (1 + l.taxRate / 100);
    tax += t;
    taxable += lineNet - t;
  });

  const grand = netSum - capped;
  return {
    gross,
    lineDiscounts,
    cartShare: share,
    net: netSum,
    tax,
    taxable,
    grand,
    cgst: tax / 2,
    sgst: tax - tax / 2,
  };
}
