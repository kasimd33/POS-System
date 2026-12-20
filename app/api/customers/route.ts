import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { customerSchema } from "@/lib/validators";

export const POST = withRole("any", async (_s, req) => {
  const parsed = customerSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, "Valid 10-digit phone required", "BAD_PHONE");

  const existing = await prisma.customer.findUnique({ where: { phone: parsed.data.phone } });
  if (existing) {
    if (parsed.data.name && !existing.name) {
      await prisma.customer.update({ where: { id: existing.id }, data: { name: parsed.data.name } });
    }
    return NextResponse.json({ customer: existing });
  }

  const customer = await prisma.customer.create({ data: parsed.data });
  return NextResponse.json({ customer }, { status: 201 });
});
