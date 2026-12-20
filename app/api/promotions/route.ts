import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { promotionSchema } from "@/lib/validators";

export const GET = withRole("any", async () => {
  const promotions = await prisma.promotion.findMany({ orderBy: { startDate: "desc" } });
  return NextResponse.json({ promotions });
});

export const POST = withRole(["ADMIN", "MANAGER"], async (_s, req) => {
  const parsed = promotionSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid promotion", "BAD_INPUT");
  }
  const d = parsed.data;
  if (d.type === "PERCENTAGE" && d.value > 100) {
    throw new HttpError(400, "A percentage discount cannot exceed 100%", "BAD_VALUE");
  }
  const promotion = await prisma.promotion.create({
    data: {
      name: d.name,
      type: d.type,
      value: d.value.toFixed(2),
      category: d.category ?? null,
      startDate: new Date(d.startDate),
      endDate: new Date(d.endDate),
      isActive: d.isActive,
    },
  });
  return NextResponse.json({ promotion }, { status: 201 });
});
