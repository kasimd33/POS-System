import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { promotionPatchSchema } from "@/lib/validators";

export const PATCH = withRole(["ADMIN", "MANAGER"], async (_s, req, ctx) => {
  const { id } = await ctx.params;
  const parsed = promotionPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid promotion update", "BAD_INPUT");
  }
  const existing = await prisma.promotion.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Promotion not found", "PROMO_NOT_FOUND");

  const d = parsed.data;
  if (d.type === "PERCENTAGE" && d.value !== undefined && d.value > 100) {
    throw new HttpError(400, "A percentage discount cannot exceed 100%", "BAD_VALUE");
  }

  const promotion = await prisma.promotion.update({
    where: { id },
    data: {
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.type !== undefined ? { type: d.type } : {}),
      ...(d.value !== undefined ? { value: d.value.toFixed(2) } : {}),
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.startDate !== undefined ? { startDate: new Date(d.startDate) } : {}),
      ...(d.endDate !== undefined ? { endDate: new Date(d.endDate) } : {}),
      ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
    },
  });
  return NextResponse.json({ promotion });
});
