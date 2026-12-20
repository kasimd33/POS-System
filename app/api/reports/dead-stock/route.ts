import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole } from "@/lib/api";

export const GET = withRole(["ADMIN", "MANAGER"], async (_s, req: NextRequest) => {
  const days = parseInt(req.nextUrl.searchParams.get("days") ?? "60", 10) || 60;
  const cutoff = new Date(Date.now() - days * 86400000);

  const sold = await prisma.orderItem.findMany({
    where: { order: { createdAt: { gte: cutoff }, status: { in: ["COMPLETED", "EXCHANGED"] } } },
    distinct: ["variantId"],
    select: { variantId: true },
  });

  const variants = await prisma.productVariant.findMany({
    where: {
      currentStock: { gt: 0 },
      id: { notIn: sold.map((s) => s.variantId) },
    },
    include: { product: { select: { name: true, styleCode: true, category: true } } },
    orderBy: { currentStock: "desc" },
  });

  const stockValue = variants.reduce((s, v) => s + Number(v.sellingPrice) * v.currentStock, 0);

  return NextResponse.json({
    days,
    stockValue,
    variants: variants.map((v) => ({
      sku: v.sku,
      productName: v.product.name,
      category: v.product.category,
      size: v.size,
      color: v.color,
      stock: v.currentStock,
      cost: Number(v.sellingPrice) * v.currentStock,
    })),
  });
});
