import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, HttpError } from "@/lib/api";

const PAGE_SIZE = 50;
const REASONS = ["SALE", "RETURN", "EXCHANGE", "RESTOCK", "DAMAGED", "THEFT", "AUDIT_ADJUSTMENT"] as const;

/** Paginated, filterable movement ledger. Read-only for every role. */
export const GET = withRole("any", async (_s, req: NextRequest) => {
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
  const variantId = sp.get("variantId") ?? undefined;
  const sku = sp.get("sku")?.trim();
  const reason = sp.get("reason")?.trim();
  const from = sp.get("from");
  const to = sp.get("to");

  if (reason && !REASONS.includes(reason as (typeof REASONS)[number]) && !["EXCHANGE_IN", "EXCHANGE_OUT"].includes(reason)) {
    throw new HttpError(400, `Unknown reason filter: ${reason}`, "BAD_REASON");
  }

  const where: Record<string, unknown> = {
    ...(variantId ? { variantId } : {}),
    ...(sku ? { variant: { sku: { contains: sku, mode: "insensitive" } } } : {}),
    ...(reason ? { reason: reason as MovementReasonFilter } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(`${to}T23:59:59.999`) } : {}),
          },
        }
      : {}),
  };
  type MovementReasonFilter = (typeof REASONS)[number] | "EXCHANGE_IN" | "EXCHANGE_OUT";

  const [movements, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      include: {
        variant: { include: { product: { select: { name: true } } } },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.stockMovement.count({ where }),
  ]);

  return NextResponse.json({
    movements: movements.map((m) => ({
      id: m.id,
      variantId: m.variantId,
      sku: m.variant.sku,
      productName: m.variant.product.name,
      size: m.variant.size,
      color: m.variant.color,
      changeQty: m.changeQty,
      reason: m.reason,
      referenceId: m.referenceId,
      note: m.note,
      userName: m.user?.name ?? "system",
      createdAt: m.createdAt,
    })),
    page,
    pageSize: PAGE_SIZE,
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  });
});
