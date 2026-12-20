import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/hash";
import { createSessionCookie } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const body = loginSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Email and password required", code: "BAD_INPUT" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email: body.data.email } });
  if (!user || !user.isActive || !(await verifyPassword(body.data.password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid email or password", code: "BAD_CREDENTIALS" }, { status: 401 });
  }

  await createSessionCookie({ uid: user.id, name: user.name, email: user.email, role: user.role });
  return NextResponse.json({ name: user.name, role: user.role });
}
