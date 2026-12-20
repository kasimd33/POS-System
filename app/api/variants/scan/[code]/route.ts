import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, HttpError } from "@/lib/api";

export const GET = withRole("any", async (_s, _req, ctx) => {
  const { code } = await ctx.params;
  const trimmed = decodeURIComponent(code).trim();
  if (!trimmed) throw new HttpError(400, "Empty scan code", "BAD_INPUT");

  const variant = await prisma.productVariant.findFirst({
    where: { OR: [{ barcode: trimmed }, { sku: { equals: trimmed, mode: "insensitive" } }] },
    include: { product: true },
  });
  if (!variant || !variant.product.isActive) {
    throw new HttpError(404, `No garment found for ${trimmed}`, "VARIANT_NOT_FOUND");
  }
  return NextResponse.json({ variant });
});
