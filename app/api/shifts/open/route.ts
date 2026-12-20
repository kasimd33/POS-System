import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { openShiftSchema } from "@/lib/validators";

export const POST = withRole("any", async (session, req) => {
  const parsed = openShiftSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Opening cash is required", "BAD_INPUT");

  const existing = await prisma.registerShift.findFirst({
    where: { userId: session.uid, status: "OPEN" },
  });
  if (existing) throw new HttpError(409, "You already have an open shift", "SHIFT_OPEN");

  const shift = await prisma.registerShift.create({
    data: { userId: session.uid, openingCash: parsed.data.openingCash.toFixed(2) },
  });
  return NextResponse.json({ shift }, { status: 201 });
});
