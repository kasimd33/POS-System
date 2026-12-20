import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole } from "@/lib/api";
import { istDayStart } from "@/lib/orders";

export const GET = withRole("any", async () => {
  const todayStart = istDayStart();
  const weekStart = new Date(todayStart.getTime() - 6 * 86400000);

  const [orders, weekOrders, payments, topItems] = await Promise.all([
    prisma.order.findMany({
      where: { createdAt: { gte: todayStart }, status: { in: ["COMPLETED", "EXCHANGED"] } },
      select: { grandTotal: true, items: { select: { quantity: true } } },
    }),
    prisma.order.findMany({
      where: { createdAt: { gte: weekStart }, status: { in: ["COMPLETED", "EXCHANGED"] } },
      select: { grandTotal: true, createdAt: true },
    }),
    prisma.payment.groupBy({
      by: ["method"],
      where: { createdAt: { gte: todayStart }, order: { status: { in: ["COMPLETED", "EXCHANGED"] } } },
      _sum: { amount: true },
    }),
    prisma.orderItem.groupBy({
      by: ["variantId"],
      where: { order: { createdAt: { gte: todayStart }, status: { in: ["COMPLETED", "EXCHANGED"] } } },
      _sum: { quantity: true, lineTotal: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 8,
    }),
  ]);

  const revenue = orders.reduce((s, o) => s + Number(o.grandTotal), 0);
  const count = orders.length;
  const itemsSold = orders.reduce((s, o) => s + o.items.reduce((q, i) => q + i.quantity, 0), 0);

  // Bucket the trailing week into IST calendar days, today last.
  const buckets: { date: string; label: string; revenue: number; orders: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const dayStart = new Date(weekStart.getTime() + i * 86400000);
    buckets.push({
      date: dayStart.toISOString().slice(0, 10),
      label: dayStart.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }),
      revenue: 0,
      orders: 0,
    });
  }
  for (const o of weekOrders) {
    const day = istDayStart(new Date(o.createdAt));
    const idx = Math.round((day.getTime() - weekStart.getTime()) / 86400000);
    if (idx >= 0 && idx < 7) {
      buckets[idx].revenue += Number(o.grandTotal);
      buckets[idx].orders += 1;
    }
  }
  const yesterdayRevenue = buckets[5].revenue;
  const deltaPct = yesterdayRevenue > 0 ? ((revenue - yesterdayRevenue) / yesterdayRevenue) * 100 : null;

  const variantIds = topItems.map((t) => t.variantId);
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds } },
    include: { product: { select: { name: true } } },
  });
  const vmap = new Map(variants.map((v) => [v.id, v]));

  const lowStock = await prisma.productVariant.findMany({
    where: { currentStock: { lte: prisma.productVariant.fields.lowStockThreshold } },
    include: { product: { select: { name: true, styleCode: true } } },
    orderBy: { currentStock: "asc" },
    take: 15,
  });

  return NextResponse.json({
    revenue,
    orderCount: count,
    itemsSold,
    aov: count > 0 ? revenue / count : 0,
    deltaPct,
    week: buckets,
    paymentSplit: payments.map((p) => ({ method: p.method, total: Number(p._sum.amount ?? 0) })),
    topSellers: topItems.map((t) => {
      const v = vmap.get(t.variantId);
      return {
        sku: v?.sku ?? "?",
        productName: v?.product.name ?? "?",
        size: v?.size,
        color: v?.color,
        qty: t._sum.quantity ?? 0,
        value: Number(t._sum.lineTotal ?? 0),
      };
    }),
    lowStock: lowStock.map((v) => ({
      sku: v.sku,
      productName: v.product.name,
      size: v.size,
      color: v.color,
      stock: v.currentStock,
      threshold: v.lowStockThreshold,
    })),
  });
});
