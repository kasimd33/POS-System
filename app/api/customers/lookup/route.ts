import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, HttpError } from "@/lib/api";

export const GET = withRole("any", async (_s, req) => {
  const phone = req.nextUrl.searchParams.get("phone")?.trim();
  if (!phone || !/^\d{10}$/.test(phone)) {
    throw new HttpError(400, "Provide a 10-digit mobile number", "BAD_PHONE");
  }

  const customer = await prisma.customer.findUnique({
    where: { phone },
    include: {
      orders: {
        where: { status: { in: ["COMPLETED", "RETURNED", "EXCHANGED"] } },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          invoiceNumber: true,
          grandTotal: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });

  return NextResponse.json({ customer });
});
