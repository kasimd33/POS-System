import "server-only";
import { prisma } from "./prisma";

const DEFAULT_ID = "main";

export async function getSettings() {
  const existing = await prisma.storeSettings.findUnique({ where: { id: DEFAULT_ID } });
  if (existing) return existing;
  return prisma.storeSettings.create({ data: { id: DEFAULT_ID } });
}
