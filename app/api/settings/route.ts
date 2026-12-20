import { NextResponse } from "next/server";
import { withRole, readJson, HttpError } from "@/lib/api";
import { settingsSchema } from "@/lib/validators";
import { getSettings } from "@/lib/settings";
import { prisma } from "@/lib/prisma";

export const GET = withRole("any", async () => {
  return NextResponse.json({ settings: await getSettings() });
});

export const PUT = withRole(["ADMIN"], async (_s, req) => {
  const parsed = settingsSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid settings", "BAD_INPUT");
  await getSettings();
  const settings = await prisma.storeSettings.update({ where: { id: "main" }, data: parsed.data });
  return NextResponse.json({ settings });
});
