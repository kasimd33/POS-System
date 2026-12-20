import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { pricePatchSchema } from "@/lib/validators";

/**
 * Price edit for one variant, or every sibling of the same style when
 * applyToAllSizes is set. Invoices are never touched — order_items keep
 * the prices actually charged.
 */
export const PATCH = withRole(["ADMIN", "MANAGER"], async (_s, req, ctx) => {
  const { id } = await ctx.params;
  const parsed = pricePatchSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid price update", "BAD_INPUT");
  }
  const { mrp, sellingPrice, applyToAllSizes } = parsed.data;

  if (mrp !== undefined && sellingPrice !== undefined && sellingPrice > mrp) {
    throw new HttpError(400, "Selling price cannot exceed MRP", "PRICE_MRP_MISMATCH");
  }

  const variant = await prisma.productVariant.findUnique({
    where: { id },
    include: { product: { select: { id: true, name: true } } },
  });
  if (!variant) throw new HttpError(404, "Variant not found", "VARIANT_NOT_FOUND");

  const data: { mrp?: string; sellingPrice?: string } = {};
  if (mrp !== undefined) data.mrp = mrp.toFixed(2);
  if (sellingPrice !== undefined) data.sellingPrice = sellingPrice.toFixed(2);

  if (applyToAllSizes) {
    // One variant crossing the sibling set: verify no sibling breaks the
    // selling <= mrp rule when only one of the two prices is supplied.
    const siblings = await prisma.productVariant.findMany({
      where: { productId: variant.productId },
      select: { id: true, mrp: true, sellingPrice: true },
    });
    for (const sib of siblings) {
      const newMrp = mrp ?? Number(sib.mrp);
      const newPrice = sellingPrice ?? Number(sib.sellingPrice);
      if (newPrice > newMrp) {
        throw new HttpError(
          400,
          `A sibling variant sells at ₹${newPrice} which would exceed the new MRP ₹${newMrp}. Set both prices together.`,
          "PRICE_MRP_MISMATCH",
        );
      }
    }
    await prisma.productVariant.updateMany({ where: { productId: variant.productId }, data });
    const count = await prisma.productVariant.count({ where: { productId: variant.productId } });
    return NextResponse.json({ updatedCount: count, product: variant.product });
  }

  const updated = await prisma.productVariant.update({ where: { id }, data });
  return NextResponse.json({ variant: updated });
});
