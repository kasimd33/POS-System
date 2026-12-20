import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";

const p = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED }),
});
await p.storeSettings.update({ where: { id: "main" }, data: { storeName: "BSmart" } });
console.log("settings renamed to BSmart");
await p.$disconnect();
