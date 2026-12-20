import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { exchangeSchema } from "@/lib/validators";
import { getSettings } from "@/lib/settings";
import { apparelGstRate, splitGstInclusive } from "@/lib/gst";
import { rupeesToPaise } from "@/lib/money";
import { generateInvoiceNumber } from "@/lib/orders";

/**
 * Returns and size/color swaps. Everything runs in one transaction:
 * the original order is marked, returned units go back on the shelf
 * (EXCHANGE_IN), swapped units come off (EXCHANGE_OUT), and any balance
 * favouring the customer lands as store credit.
 */
export const POST = withRole(["ADMIN", "MANAGER"], async (_s, req, ctx) => {
  const { id } = await ctx.params;
  const parsed = exchangeSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid exchange", "BAD_INPUT");
  }
  const { returns, swaps, extraPayments, note } = parsed.data;
  const settings = await getSettings();

  const original = await prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { variant: true } },
      customer: true,
    },
  });
  if (!original) throw new HttpError(404, "Invoice not found", "ORDER_NOT_FOUND");
  if (original.status === "HELD" || original.status === "VOIDED") {
    throw new HttpError(400, `A ${original.status.toLowerCase()} order cannot be exchanged`, "BAD_STATUS");
  }

  const ageDays = (Date.now() - original.createdAt.getTime()) / 86400000;
  if (ageDays > settings.returnWindowDays) {
    throw new HttpError(400, `Return window of ${settings.returnWindowDays} days has passed`, "WINDOW_CLOSED");
  }

  const itemsById = new Map(original.items.map((i) => [i.id, i]));

  // Per-unit value the customer actually paid for each line, after that
  // line's share of discounts. GST is embedded, so this is the refund basis.
  const unitNetPaise = (itemId: string) => {
    const item = itemsById.get(itemId);
    if (!item) throw new HttpError(404, `Invoice line ${itemId} not found`, "ITEM_NOT_FOUND");
    return Math.round((Number(item.lineTotal) * 100) / item.quantity);
  };

  interface ReturnPlan {
    itemId: string;
    variantId: string;
    quantity: number;
    valuePaise: number;
  }
  const returnPlans: ReturnPlan[] = [];

  for (const r of [...returns, ...swaps]) {
    const item = itemsById.get(r.itemId);
    if (!item) throw new HttpError(404, `Invoice line ${r.itemId} not found`, "ITEM_NOT_FOUND");
    const alreadyReturned = item.returnedQty + r.quantity;
    if (alreadyReturned > item.quantity) {
      throw new HttpError(400, `Line ${item.variant.sku} only has ${item.quantity - item.returnedQty} unreturned unit(s)`, "OVER_RETURN");
    }
    returnPlans.push({
      itemId: r.itemId,
      variantId: item.variantId,
      quantity: r.quantity,
      valuePaise: unitNetPaise(r.itemId) * r.quantity,
    });
  }

  // Swap targets are priced at today's DB price, never the old invoice.
  const swapVariantIds = [...new Set(swaps.map((s) => s.toVariantId))];
  const swapVariants = await prisma.productVariant.findMany({
    where: { id: { in: swapVariantIds } },
    include: { product: true },
  });
  const swapById = new Map(swapVariants.map((v) => [v.id, v]));

  interface NewLine {
    variant: (typeof swapVariants)[number];
    quantity: number;
    netPaise: number;
    taxRate: number;
  }
  const newLines: NewLine[] = [];
  let newValuePaise = 0;
  for (const swap of swaps) {
    const variant = swapById.get(swap.toVariantId);
    if (!variant || !variant.product.isActive) {
      throw new HttpError(400, `Replacement ${swap.toVariantId} is not available`, "VARIANT_NOT_FOUND");
    }
    const net = rupeesToPaise(variant.sellingPrice) * swap.quantity;
    const taxRate =
      variant.product.taxRateOverride ??
      apparelGstRate(
        Number(variant.sellingPrice),
        Number(settings.apparelGstThreshold),
        settings.gstLowRate,
        settings.gstHighRate,
      );
    newValuePaise += net;
    newLines.push({ variant, quantity: swap.quantity, netPaise: net, taxRate });
  }

  const returnedValuePaise = returnPlans.reduce((s, r) => s + r.valuePaise, 0);
  const diffPaise = newValuePaise - returnedValuePaise;

  const extraPaise = extraPayments.reduce((s, p) => s + rupeesToPaise(p.amount), 0);
  if (diffPaise > 0 && extraPaise < diffPaise) {
    throw new HttpError(400, "Customer owes more for the replacement items — collect the difference", "UNDERPAID");
  }

  if (original.customerId == null && diffPaise < 0) {
    throw new HttpError(400, "Attach a customer phone to refund the balance", "NO_CUSTOMER");
  }

  const creditPaise = diffPaise < 0 ? -diffPaise : 0;

  const exchangeOrder = await prisma.$transaction(
      async (tx) => {
    for (const plan of returnPlans) {
      await tx.orderItem.update({
        where: { id: plan.itemId },
        data: { returnedQty: { increment: plan.quantity } },
      });
    }

    if (creditPaise > 0 && original.customerId) {
      await tx.customer.update({
        where: { id: original.customerId },
        data: { storeCreditBalance: { increment: (creditPaise / 100).toFixed(2) } },
      });
    }

    const created = await tx.order.create({
      data: {
        invoiceNumber: await generateInvoiceNumber(),
        shiftId: original.shiftId,
        customerId: original.customerId,
        cashierId: original.cashierId,
        subtotal: (newValuePaise / 100).toFixed(2),
        discountTotal: (Math.max(0, returnedValuePaise - newValuePaise) / 100).toFixed(2),
        taxTotal: (
          newLines.reduce((s, l) => s + splitGstInclusive(l.netPaise / 100, l.taxRate).taxPaise, 0) / 100
        ).toFixed(2),
        grandTotal: (Math.max(diffPaise, 0) / 100).toFixed(2),
        status: swaps.length > 0 ? "EXCHANGED" : "RETURNED",
        parentOrderId: original.id,
        note: note ?? null,
        items: {
          create: newLines.map((l) => {
            const split = splitGstInclusive(l.netPaise / 100, l.taxRate);
            return {
              variantId: l.variant.id,
              quantity: l.quantity,
              unitMrp: l.variant.mrp,
              unitPrice: l.variant.sellingPrice,
              discountAmount: "0",
              taxRate: l.taxRate,
              taxAmount: (split.taxPaise / 100).toFixed(2),
              lineTotal: (l.netPaise / 100).toFixed(2),
            };
          }),
        },
        payments: {
          create: [
            ...(diffPaise > 0
              ? extraPayments.map((p) => ({
                  method: p.method,
                  amount: (rupeesToPaise(p.amount) / 100).toFixed(2),
                  referenceId: p.referenceId ?? null,
                }))
              : []),
            ...(creditPaise > 0
              ? [
                  {
                    method: "STORE_CREDIT" as const,
                    amount: (creditPaise / 100).toFixed(2),
                    referenceId: original.invoiceNumber,
                  },
                ]
              : []),
          ],
        },
      },
      include: { items: { include: { variant: { include: { product: true } } } }, payments: true },
    });

    // Stock: returned garments come in, replacements go out.
    for (const plan of returnPlans) {
      await tx.productVariant.update({
        where: { id: plan.variantId },
        data: { currentStock: { increment: plan.quantity } },
      });
      await tx.stockMovement.create({
        data: {
          variantId: plan.variantId,
          changeQty: plan.quantity,
          reason: swaps.length > 0 ? "EXCHANGE" : "RETURN",
          referenceId: created.invoiceNumber,
          createdBy: original.cashierId,
        },
      });
    }
    for (const line of newLines) {
      const res = await tx.productVariant.updateMany({
        where: { id: line.variant.id, currentStock: { gte: line.quantity } },
        data: { currentStock: { decrement: line.quantity } },
      });
      if (res.count === 0) {
        throw new HttpError(409, `Not enough stock for ${line.variant.sku}`, "OUT_OF_STOCK");
      }
      await tx.stockMovement.create({
        data: {
          variantId: line.variant.id,
          changeQty: -line.quantity,
          reason: "EXCHANGE",
          referenceId: created.invoiceNumber,
          createdBy: original.cashierId,
        },
      });
    }

    await tx.order.update({
      where: { id: original.id },
      data: { status: swaps.length > 0 ? "EXCHANGED" : "RETURNED" },
    });

    return created;
    },
      { timeout: 20000, maxWait: 10000 },
    );

  return NextResponse.json({ order: exchangeOrder, storeCreditIssued: creditPaise / 100 }, { status: 201 });
});
