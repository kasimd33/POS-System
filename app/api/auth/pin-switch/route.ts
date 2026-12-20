import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPin } from "@/lib/hash";
import { createSessionCookie } from "@/lib/auth";
import { pinSwitchSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const body = pinSwitchSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Enter a 4-digit PIN", code: "BAD_INPUT" }, { status: 400 });
  }

  // Users are a handful of rows; comparing PIN hashes in memory keeps the
  // terminal switch instant without a PIN lookup index.
  const users = await prisma.user.findMany({ where: { isActive: true, pinHash: { not: null } } });
  for (const user of users) {
    if (await verifyPin(body.data.pin, user.pinHash)) {
      await createSessionCookie({ uid: user.id, name: user.name, email: user.email, role: user.role });
      return NextResponse.json({ name: user.name, role: user.role });
    }
  }
  return NextResponse.json({ error: "PIN not recognised", code: "BAD_PIN" }, { status: 401 });
}
