import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole } from "@/lib/api";

export const GET = withRole("any", async (session) => {
  const shift = await prisma.registerShift.findFirst({
    where: { userId: session.uid, status: "OPEN" },
    include: {
      orders: { where: { status: "COMPLETED" }, select: { grandTotal: true } },
    },
  });
  if (!shift) return NextResponse.json({ shift: null });

  const cashAgg = await prisma.payment.aggregate({
    where: { method: "CASH", order: { shiftId: shift.id } },
    _sum: { amount: true },
  });

  return NextResponse.json({
    shift: {
      ...shift,
      orders: undefined,
      salesCount: shift.orders.length,
      salesTotal: shift.orders.reduce((s, o) => s + Number(o.grandTotal), 0),
      cashTotal: Number(cashAgg._sum.amount ?? 0),
    },
  });
});
