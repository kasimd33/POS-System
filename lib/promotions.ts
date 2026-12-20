import "server-only";
import { prisma } from "./prisma";

export interface ActivePromo {
  id: string;
  name: string;
  type: string;
  value: number;
  category: string | null;
}

/** Promotions whose date window covers right now. */
export async function getActivePromotions(): Promise<ActivePromo[]> {
  const now = new Date();
  const promos = await prisma.promotion.findMany({
    where: { isActive: true, startDate: { lte: now }, endDate: { gte: now } },
  });
  return promos.map((p) => ({
    id: p.id,
    name: p.name,
    type: p.type,
    value: Number(p.value),
    category: p.category,
  }));
}

/**
 * Best active promotion for a product (deepest discount wins when several
 * apply). category: null targets every product; otherwise it must equal the
 * product's category exactly. Returns the discounted unit price in rupees —
 * base selling_price in the catalog is never modified.
 */
export function effectiveUnitPrice(
  sellingPrice: number | string | { toString(): string },
  productCategory: string,
  promos: ActivePromo[],
): { price: number; promo: ActivePromo | null } {
  const base = typeof sellingPrice === "number" ? sellingPrice : parseFloat(sellingPrice.toString());
  let best: ActivePromo | null = null;
  let bestPrice = base;
  for (const promo of promos) {
    if (promo.category !== null && promo.category !== productCategory) continue;
    const discounted =
      promo.type === "PERCENTAGE"
        ? Math.max(0, base * (1 - promo.value / 100))
        : Math.max(0, base - promo.value);
    if (discounted < bestPrice) {
      bestPrice = discounted;
      best = promo;
    }
  }
  return { price: Math.round(bestPrice * 100) / 100, promo: best };
}
