import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { createOrderSchema } from "@/lib/validators";
import { getSettings } from "@/lib/settings";
import { apparelGstRate, splitGstInclusive } from "@/lib/gst";
import { rupeesToPaise } from "@/lib/money";
import { generateInvoiceNumber } from "@/lib/orders";
import { getActivePromotions, effectiveUnitPrice } from "@/lib/promotions";

export const GET = withRole("any", async (_s, req) => {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const status = req.nextUrl.searchParams.get("status")?.trim();

  const orders = await prisma.order.findMany({
    where: {
      AND: [
        status ? { status: status as "HELD" } : {},
        q
          ? {
              OR: [
                { invoiceNumber: { contains: q, mode: "insensitive" } },
                { customer: { phone: { startsWith: q } } },
              ],
            }
          : {},
      ],
    },
    include: {
      customer: { select: { name: true, phone: true } },
      items: { include: { variant: { include: { product: { select: { name: true } } } } } },
      payments: true,
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ orders });
});

export const POST = withRole("any", async (session, req) => {
  const parsed = createOrderSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid order", "BAD_INPUT");
  }
  const data = parsed.data;

  // Offline replay protection: the same client UUID always maps to the
  // first order that landed.
  if (data.localRefId) {
    const dupe = await prisma.order.findUnique({
      where: { localRefId: data.localRefId },
      include: { items: { include: { variant: { include: { product: true } } } }, payments: true },
    });
    if (dupe) return NextResponse.json({ order: dupe, duplicate: true });
  }

  const settings = await getSettings();
  const promos = await getActivePromotions();

  // Resolve (or lazily create) the customer from the counter phone capture.
  let customerId = data.customerId ?? null;
  if (!customerId && data.phone) {
    const customer = await prisma.customer.upsert({
      where: { phone: data.phone },
      update: {},
      create: { phone: data.phone },
    });
    customerId = customer.id;
  }

  const variants = await prisma.productVariant.findMany({
    where: { id: { in: data.items.map((i) => i.variantId) } },
    include: { product: true },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));

  // Everything below is computed in paise from DB prices — client totals
  // are treated as display hints only.
  interface Line {
    variantId: string;
    quantity: number;
    unitMrp: number;
    unitPrice: number;
    lineDiscount: number;
    lineNet: number;
    taxRate: number;
    tax: number;
  }
  const lines: Line[] = [];
  let subtotalPaise = 0;

  for (const item of data.items) {
    const variant = byId.get(item.variantId);
    if (!variant || !variant.product.isActive) {
      throw new HttpError(400, `Variant ${item.variantId} is not available`, "VARIANT_NOT_FOUND");
    }
    // Promotions discount the effective charge; the catalog price is untouched.
    const { price: promoPrice } = effectiveUnitPrice(variant.sellingPrice, variant.product.category, promos);
    const unitPrice = rupeesToPaise(promoPrice);
    const gross = unitPrice * item.quantity;
    const lineDiscount = Math.min(rupeesToPaise(item.discount), gross);
    const net = gross - lineDiscount;

    const taxRate =
      variant.product.taxRateOverride ??
      apparelGstRate(
        Number(promoPrice),
        Number(settings.apparelGstThreshold),
        settings.gstLowRate,
        settings.gstHighRate,
      );

    subtotalPaise += gross;
    lines.push({
      variantId: variant.id,
      quantity: item.quantity,
      unitMrp: rupeesToPaise(variant.mrp),
      unitPrice,
      lineDiscount,
      lineNet: net,
      taxRate,
      tax: 0,
    });
  }

  // Cart-level discount is spread across lines proportionally so each
  // item keeps a correct GST-inclusive breakdown on the receipt.
  const cartDiscountPaise = Math.min(rupeesToPaise(data.cartDiscount), subtotalPaise);
  const netBeforeCart = lines.reduce((s, l) => s + l.lineNet, 0);
  if (cartDiscountPaise > 0 && netBeforeCart > 0) {
    let allocated = 0;
    lines.forEach((line, i) => {
      const share = i === lines.length - 1 ? cartDiscountPaise - allocated : Math.floor((line.lineNet * cartDiscountPaise) / netBeforeCart);
      allocated += share;
      line.lineNet -= share;
      line.lineDiscount += share;
    });
  }

  let taxTotalPaise = 0;
  let grandPaise = 0;
  for (const line of lines) {
    const { taxPaise } = splitGstInclusive(line.lineNet / 100, line.taxRate);
    line.tax = taxPaise;
    taxTotalPaise += taxPaise;
    grandPaise += line.lineNet;
  }
  const discountTotalPaise = subtotalPaise - grandPaise;

  const paymentPaise = data.payments.map((p) => ({ ...p, paise: rupeesToPaise(p.amount) }));
  const paidPaise = paymentPaise.reduce((s, p) => s + p.paise, 0);

  if (!data.hold && paidPaise < grandPaise) {
    throw new HttpError(400, "Payments do not cover the bill total", "UNDERPAID");
  }

  // A shift with a recorded opening float is mandatory to bill.
  const shift =
    !data.hold
      ? await prisma.registerShift.findFirst({ where: { userId: session.uid, status: "OPEN" } })
      : null;
  if (!data.hold && !shift) {
    throw new HttpError(409, "Open a register shift before billing", "SHIFT_REQUIRED");
  }

  const storeCreditPaise = paymentPaise
    .filter((p) => p.method === "STORE_CREDIT")
    .reduce((s, p) => s + p.paise, 0);

  const order = await prisma.$transaction(
      async (tx) => {
    if (storeCreditPaise > 0) {
      if (!customerId) throw new HttpError(400, "Store credit needs a customer phone", "NO_CUSTOMER");
      const customer = await tx.customer.findUnique({ where: { id: customerId } });
      if (!customer || Number(customer.storeCreditBalance) * 100 < storeCreditPaise) {
        throw new HttpError(400, "Not enough store credit on this customer", "NO_CREDIT");
      }
      await tx.customer.update({
        where: { id: customerId },
        data: { storeCreditBalance: { decrement: (storeCreditPaise / 100).toFixed(2) } },
      });
    }

    const created = await tx.order.create({
      data: {
        invoiceNumber: await generateInvoiceNumber(),
        shiftId: shift?.id ?? null,
        customerId,
        cashierId: session.uid,
        subtotal: (subtotalPaise / 100).toFixed(2),
        discountTotal: (discountTotalPaise / 100).toFixed(2),
        taxTotal: (taxTotalPaise / 100).toFixed(2),
        grandTotal: (grandPaise / 100).toFixed(2),
        status: data.hold ? "HELD" : "COMPLETED",
        localRefId: data.localRefId ?? null,
        note: data.note ?? null,
        items: {
          create: lines.map((l) => ({
            variantId: l.variantId,
            quantity: l.quantity,
            unitMrp: (l.unitMrp / 100).toFixed(2),
            unitPrice: (l.unitPrice / 100).toFixed(2),
            discountAmount: (l.lineDiscount / 100).toFixed(2),
            taxRate: l.taxRate,
            taxAmount: (l.tax / 100).toFixed(2),
            lineTotal: (l.lineNet / 100).toFixed(2),
          })),
        },
        payments: data.hold
          ? undefined
          : {
              create: paymentPaise.map((p) => ({
                method: p.method,
                amount: (p.paise / 100).toFixed(2),
                referenceId: p.referenceId ?? null,
              })),
            },
      },
      include: { items: { include: { variant: { include: { product: true } } } }, payments: true },
    });

    // Held carts do not touch stock — garments stay on the shelf until
    // the sale actually completes.
    if (!data.hold) {
      for (const item of created.items) {
        const res = await tx.productVariant.updateMany({
          where: { id: item.variantId, currentStock: { gte: item.quantity } },
          data: { currentStock: { decrement: item.quantity } },
        });
        if (res.count === 0) {
          throw new HttpError(409, `Not enough stock left for ${item.variant.sku}`, "OUT_OF_STOCK");
        }
        await tx.stockMovement.create({
          data: {
            variantId: item.variantId,
            changeQty: -item.quantity,
            reason: "SALE",
            referenceId: created.invoiceNumber,
            createdBy: session.uid,
          },
        });
      }
    }

    return created;
    },
      { timeout: 20000, maxWait: 10000 },
    );

  return NextResponse.json({ order }, { status: 201 });
});
