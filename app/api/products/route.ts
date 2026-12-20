import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole } from "@/lib/api";
import { getActivePromotions, effectiveUnitPrice } from "@/lib/promotions";

export const GET = withRole("any", async (_s, req: NextRequest) => {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const category = req.nextUrl.searchParams.get("category")?.trim();
  const all = req.nextUrl.searchParams.get("all") === "1";

  const [products, promos] = await Promise.all([
    prisma.product.findMany({
      where: {
        ...(all ? {} : { isActive: true }),
        AND: [
          q
            ? {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { styleCode: { contains: q, mode: "insensitive" } },
                  { brand: { contains: q, mode: "insensitive" } },
                  { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
                ],
              }
            : {},
          category && category !== "All" ? { category } : {},
        ],
      },
      include: {
        variants: all
          ? { orderBy: [{ color: "asc" }, { size: "asc" }] }
          : {
              where: { currentStock: { gt: 0 } },
              orderBy: [{ color: "asc" }, { size: "asc" }],
            },
      },
      orderBy: { createdAt: "asc" },
    }),
    getActivePromotions(),
  ]);

  // Attach the promo-adjusted charge per variant; base selling_price stays
  // untouched in the DB. POS and inventory both read from this.
  const withPromos = products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => {
      const { price, promo } = effectiveUnitPrice(v.sellingPrice, p.category, promos);
      return { ...v, effectivePrice: price.toFixed(2), promoName: promo?.name ?? null };
    }),
  }));

  return NextResponse.json({ products: withPromos });
});
