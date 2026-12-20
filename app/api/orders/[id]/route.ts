import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, HttpError } from "@/lib/api";

// Held carts can be discarded. Completed invoices are never deleted —
// voiding is an admin-only flow and deliberately not exposed in the MVP.
export const DELETE = withRole("any", async (session, _req, ctx) => {
  const { id } = await ctx.params;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw new HttpError(404, "Order not found", "ORDER_NOT_FOUND");
  if (order.status !== "HELD") {
    throw new HttpError(400, "Only held carts can be discarded", "NOT_HELD");
  }
  if (order.cashierId !== session.uid && session.role === "CASHIER") {
    throw new HttpError(403, "This held cart belongs to another cashier", "FORBIDDEN");
  }
  await prisma.order.delete({ where: { id } });
  return new NextResponse(null, { status: 204 });
});
