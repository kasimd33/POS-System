import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { adjustSchema } from "@/lib/validators";

/**
 * Manual stock adjustment. Always a transaction: variant update + ledger row.
 * REMOVE below zero needs the explicit audit override (allowNegative + note),
 * so a mis-scanned count can't silently gut the shelf.
 */
export const POST = withRole(["ADMIN", "MANAGER"], async (session, req) => {
  const parsed = adjustSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid adjustment", "BAD_INPUT");
  }
  const { variantId, action, quantity, reason, note, allowNegative } = parsed.data;

  const result = await prisma.$transaction(
      async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      include: { product: { select: { name: true, styleCode: true } } },
    });
    if (!variant) throw new HttpError(404, "Variant not found", "VARIANT_NOT_FOUND");

    const current = variant.currentStock;
    let delta: number;
    let next: number;
    if (action === "SET") {
      delta = quantity - current;
      next = quantity;
    } else if (action === "ADD") {
      delta = quantity;
      next = current + quantity;
    } else {
      delta = -quantity;
      next = current - quantity;
    }

    if (next < 0 && !allowNegative) {
      throw new HttpError(
        409,
        `Adjustment would take ${variant.sku} to ${next}. Tick the audit override to force it.`,
        "NEGATIVE_STOCK",
      );
    }
    if (next < 0 && !note) {
      throw new HttpError(400, "A negative override requires a note for the audit trail", "NOTE_REQUIRED");
    }

    const updated = await tx.productVariant.update({
      where: { id: variantId },
      data: { currentStock: next },
    });
    await tx.stockMovement.create({
      data: {
        variantId,
        changeQty: delta,
        reason,
        note: note ?? null,
        createdBy: session.uid,
      },
    });
    return updated;
    },
      { timeout: 20000, maxWait: 10000 },
    );

  return NextResponse.json({ variant: result }, { status: 200 });
});
