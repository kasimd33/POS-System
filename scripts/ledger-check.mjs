import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";

const p = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED }),
});

const mv = await p.stockMovement.findMany({ orderBy: { createdAt: "desc" }, take: 6 });
for (const m of mv) {
  console.log(`${m.reason} ${m.changeQty > 0 ? "+" : ""}${m.changeQty} ref=${m.referenceId}`);
}
const v = await p.productVariant.findUnique({ where: { sku: "OCT-BLA-L" } });
const sum = await p.stockMovement.aggregate({ where: { variantId: v.id }, _sum: { changeQty: true } });
console.log(`OCT-BLA-L stock=${v.currentStock} ledgerSum=${sum._sum.changeQty}`);
await p.$disconnect();
