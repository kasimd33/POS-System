import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";
import { hashPassword } from "../lib/hash.ts";

const p = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED }),
});

const pwd = await hashPassword("bsmart123");
const staff = [
  { email: "owner@bsmart.test", old: "owner@vastra.test", name: "Priya Shah" },
  { email: "manager@bsmart.test", old: "manager@vastra.test", name: "Rahul Verma" },
  { email: "cashier@bsmart.test", old: "cashier@vastra.test", name: "Sneha Patil" },
];
for (const s of staff) {
  await p.user.update({
    where: { email: s.old },
    data: { email: s.email, passwordHash: pwd },
  });
  console.log(`user → ${s.email}`);
}
const brands = await p.product.updateMany({
  where: { brand: { contains: "Vastra" } },
  data: { brand: "BSmart" },
});
console.log(`products rebranded: ${brands.count}`);
await p.$disconnect();
