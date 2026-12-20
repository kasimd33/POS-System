import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { closeShiftSchema } from "@/lib/validators";

export const POST = withRole("any", async (session, req) => {
  const parsed = closeShiftSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Counted cash is required", "BAD_INPUT");

  const shift = await prisma.registerShift.findFirst({
    where: { userId: session.uid, status: "OPEN" },
  });
  if (!shift) throw new HttpError(409, "No open shift to close", "NO_SHIFT");

  const agg = await prisma.payment.aggregate({
    where: {
      method: "CASH",
      order: { shiftId: shift.id, status: { not: "HELD" } },
    },
    _sum: { amount: true },
  });

  // Opening float plus every cash payment taken during the shift.
  // Refunds (negative cash rows, if any) net out automatically.
  const expected = Number(shift.openingCash) + Number(agg._sum.amount ?? 0);
  const actual = parsed.data.actualCash;
  const variance = actual - expected;

  const closed = await prisma.registerShift.update({
    where: { id: shift.id },
    data: {
      closedAt: new Date(),
      status: "CLOSED",
      expectedCash: expected.toFixed(2),
      actualCash: actual.toFixed(2),
      variance: variance.toFixed(2),
    },
  });
  return NextResponse.json({ shift: closed });
});
