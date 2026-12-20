import "dotenv/config";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";
import { hashPassword } from "../lib/hash";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL_UNPOOLED });
const prisma = new PrismaClient({ adapter });

function sku(style: string, color: string, size: string) {
  return `${style}-${color.slice(0, 3).toUpperCase()}-${size}`;
}

function barcode(seq: number) {
  // 13-digit numeric strings, unique per variant; the scanner treats
  // Code-128 and EAN identically at the keyboard-wedge level.
  return `89${String(100000000 + seq * 7).padStart(11, "0")}`;
}

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

interface SeedProduct {
  name: string;
  category: string;
  brand: string;
  styleCode: string;
  hsn: string;
  mrp: number;
  price: number;
  sizes: string[];
  colors: string[];
  stockPerVariant: number;
}

const CATALOG: SeedProduct[] = [
  {
    name: "Oversized Cotton Tee",
    category: "T-Shirts",
    brand: "Vastra",
    styleCode: "OCT",
    hsn: "6109",
    mrp: 999,
    price: 799,
    sizes: ["S", "M", "L", "XL"],
    colors: ["Black", "White", "Navy"],
    stockPerVariant: 12,
  },
  {
    name: "Straight Fit Kurta",
    category: "Kurtas",
    brand: "Vastra",
    styleCode: "SKT",
    hsn: "6211",
    mrp: 1499,
    price: 1199,
    sizes: SIZES,
    colors: ["Maroon", "Teal", "Ivory"],
    stockPerVariant: 8,
  },
  {
    name: "Slim Fit Stretch Denim",
    category: "Jeans",
    brand: "Vastra Denim",
    styleCode: "SFD",
    hsn: "6203",
    mrp: 2499,
    price: 1999,
    sizes: ["30", "32", "34", "36"],
    colors: ["Indigo", "Black"],
    stockPerVariant: 6,
  },
  {
    name: "Printed Cotton Shirt",
    category: "Shirts",
    brand: "Vastra",
    styleCode: "PCS",
    hsn: "6205",
    mrp: 1799,
    price: 1349,
    sizes: ["S", "M", "L", "XL"],
    colors: ["Olive", "Sky"],
    stockPerVariant: 9,
  },
  {
    name: "Ribbed Crew Sweater",
    category: "Winterwear",
    brand: "Vastra",
    styleCode: "RCS",
    hsn: "6110",
    mrp: 2199,
    price: 1749,
    sizes: ["M", "L", "XL"],
    colors: ["Charcoal", "Beige"],
    stockPerVariant: 4,
  },
];

async function main() {
  const pwd = await hashPassword("vastra123");
  const pin = await hashPassword("1234");
  const pinM = await hashPassword("2345");
  const pinA = await hashPassword("9999");

  await prisma.storeSettings.upsert({
    where: { id: "main" },
    update: {},
    create: {
      id: "main",
      storeName: "BSmart",
      gstin: "27ABCDE1234F1Z5",
      address: "Shop 14, Linking Road, Bandra West, Mumbai 400050",
      phone: "9820011223",
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "owner@vastra.test" },
    update: {},
    create: {
      name: "Priya Shah",
      email: "owner@vastra.test",
      passwordHash: pwd,
      pinHash: pinA,
      role: "ADMIN",
    },
  });
  await prisma.user.upsert({
    where: { email: "manager@vastra.test" },
    update: {},
    create: {
      name: "Rahul Verma",
      email: "manager@vastra.test",
      passwordHash: pwd,
      pinHash: pinM,
      role: "MANAGER",
    },
  });
  await prisma.user.upsert({
    where: { email: "cashier@vastra.test" },
    update: {},
    create: {
      name: "Sneha Patil",
      email: "cashier@vastra.test",
      passwordHash: pwd,
      pinHash: pin,
      role: "CASHIER",
    },
  });

  let seq = 1;
  for (const p of CATALOG) {
    const product = await prisma.product.upsert({
      where: { styleCode: p.styleCode },
      update: {},
      create: {
        name: p.name,
        category: p.category,
        brand: p.brand,
        styleCode: p.styleCode,
        hsnCode: p.hsn,
        baseMrp: p.mrp,
        basePrice: p.price,
      },
    });

    for (const color of p.colors) {
      for (const size of p.sizes) {
        await prisma.productVariant.upsert({
          where: { sku: sku(p.styleCode, color, size) },
          update: {},
          create: {
            productId: product.id,
            sku: sku(p.styleCode, color, size),
            barcode: barcode(seq++),
            size,
            color,
            mrp: p.mrp,
            sellingPrice: p.price,
            currentStock: p.stockPerVariant,
            lowStockThreshold: 3,
          },
        });
      }
    }
  }

  await prisma.customer.upsert({
    where: { phone: "9812345670" },
    update: {},
    create: { name: "Ananya Rao", phone: "9812345670", storeCreditBalance: 250 },
  });
  await prisma.customer.upsert({
    where: { phone: "9898989898" },
    update: {},
    create: { name: "Farhan Khan", phone: "9898989898" },
  });

  console.log(`Seeded users (admin ${admin.email}), ${CATALOG.length} products, ${seq - 1} variants.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
