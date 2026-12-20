import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, readJson, HttpError } from "@/lib/api";
import { matrixSchema } from "@/lib/validators";

function colorCode(color: string) {
  return color.replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
}

// Deterministic 13-digit numeric barcode pool: keeps EAN-style labels and
// avoids collisions by scanning past anything already used.
async function nextBarcode(count: number): Promise<string[]> {
  const last = await prisma.productVariant.findFirst({
    orderBy: { barcode: "desc" },
    select: { barcode: true },
  });
  let n = last ? parseInt(last.barcode, 10) + 1 : 8900000000001;
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(String(n++));
  return out;
}

export const POST = withRole(["ADMIN"], async (_s, req) => {
  const parsed = matrixSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Invalid product data";
    throw new HttpError(400, msg, "BAD_INPUT");
  }
  const data = parsed.data;

  const clash = await prisma.product.findUnique({ where: { styleCode: data.styleCode } });
  if (clash) throw new HttpError(409, `Style code ${data.styleCode} already exists`, "STYLE_EXISTS");

  const combos: { size: string; color: string }[] = [];
  for (const color of data.colors) for (const size of data.sizes) combos.push({ size, color });

  const barcodes = await nextBarcode(combos.length);

  const product = await prisma.product.create({
    data: {
      name: data.name,
      category: data.category,
      brand: data.brand,
      styleCode: data.styleCode,
      hsnCode: data.hsnCode,
      baseMrp: data.baseMrp,
      basePrice: data.basePrice,
      taxRateOverride: data.taxRateOverride ?? null,
      variants: {
        create: combos.map((c, i) => ({
          sku: `${data.styleCode}-${colorCode(c.color)}-${c.size}`,
          barcode: barcodes[i],
          size: c.size,
          color: c.color,
          mrp: data.baseMrp,
          sellingPrice: data.basePrice,
          currentStock: data.stockPerVariant,
        })),
      },
    },
    include: { variants: true },
  });

  return NextResponse.json({ product, variantCount: product.variants.length }, { status: 201 });
});
