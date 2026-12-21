import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";
import { hashPassword } from "../lib/hash.ts";

const p = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED }),
});

const staff = [
  { email: "owner@bsmart.test", name: "Admin" },
  { email: "manager@bsmart.test", name: "Manager" },
  { email: "cashier@bsmart.test", name: "Staff" },
];
for (const s of staff) {
  await p.user.update({ where: { email: s.email }, data: { name: s.name } });
  console.log(`user ${s.email} → ${s.name}`);
}
const brands = await p.product.updateMany({
  where: { brand: { contains: "Vastra" } },
  data: { brand: "BSmart" },
});
console.log(`products rebranded: ${brands.count}`);
await p.$disconnect();
