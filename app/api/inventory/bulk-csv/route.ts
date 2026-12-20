import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withRole, HttpError } from "@/lib/api";

interface CsvRow {
  sku: string;
  add_stock?: string;
  mrp?: string;
  selling_price?: string;
}

function parseCsv(text: string): { rows: CsvRow[]; headerMissing: boolean } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { rows: [], headerMissing: true };
  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  if (idx("sku") === -1) return { rows: [], headerMissing: true };

  const rows: CsvRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((c) => c.trim());
    rows.push({
      sku: cells[idx("sku")] ?? "",
      add_stock: idx("add_stock") === -1 ? undefined : cells[idx("add_stock")],
      mrp: idx("mrp") === -1 ? undefined : cells[idx("mrp")],
      selling_price: idx("selling_price") === -1 ? undefined : cells[idx("selling_price")],
    });
  }
  return { rows, headerMissing: false };
}

/**
 * Bulk CSV: sku, add_stock?, mrp?, selling_price?. Bad rows are skipped and
 * reported, never fatal to the batch. Stock additions run as RESTOCK
 * movements inside the same transaction as the variant updates.
 */
export const POST = withRole(["ADMIN", "MANAGER"], async (session, req) => {
  const contentType = req.headers.get("content-type") ?? "";
  let csvText = "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Attach a CSV file field named 'file'", "NO_FILE");
    csvText = await file.text();
  } else {
    csvText = await req.text();
  }

  const { rows, headerMissing } = parseCsv(csvText);
  if (headerMissing) {
    throw new HttpError(400, "CSV needs a header row containing at least 'sku'", "BAD_HEADER");
  }

  const skippedSkus: string[] = [];
  const errors: { sku: string; error: string }[] = [];
  const valid: (CsvRow & { addStock?: number; newMrp?: number; newPrice?: number })[] = [];

  for (const row of rows) {
    if (!row.sku) {
      errors.push({ sku: "(blank)", error: "Missing sku" });
      continue;
    }
    const addStock = row.add_stock ? parseInt(row.add_stock, 10) : undefined;
    const newMrp = row.mrp ? parseFloat(row.mrp) : undefined;
    const newPrice = row.selling_price ? parseFloat(row.selling_price) : undefined;

    if (addStock !== undefined && (!Number.isInteger(addStock) || addStock <= 0)) {
      errors.push({ sku: row.sku, error: `add_stock must be a positive whole number (got "${row.add_stock}")` });
      continue;
    }
    if (newMrp !== undefined && (!Number.isFinite(newMrp) || newMrp <= 0)) {
      errors.push({ sku: row.sku, error: `mrp must be positive (got "${row.mrp}")` });
      continue;
    }
    if (newPrice !== undefined && (!Number.isFinite(newPrice) || newPrice <= 0)) {
      errors.push({ sku: row.sku, error: `selling_price must be positive (got "${row.selling_price}")` });
      continue;
    }
    if (newMrp !== undefined && newPrice !== undefined && newPrice > newMrp) {
      errors.push({ sku: row.sku, error: `selling_price ${newPrice} exceeds mrp ${newMrp}` });
      continue;
    }
    if (addStock === undefined && newMrp === undefined && newPrice === undefined) {
      errors.push({ sku: row.sku, error: "Row has nothing to do" });
      continue;
    }
    valid.push({ ...row, addStock, newMrp, newPrice });
  }

  const updatedCount = await prisma.$transaction(
      async (tx) => {
    let count = 0;
    for (const row of valid) {
      const variant = await tx.productVariant.findUnique({ where: { sku: row.sku } });
      if (!variant) {
        skippedSkus.push(row.sku);
        errors.push({ sku: row.sku, error: "Unknown SKU" });
        continue;
      }

      const data: { mrp?: string; sellingPrice?: string; currentStock?: { increment: number } } = {};
      if (row.newMrp !== undefined) data.mrp = row.newMrp.toFixed(2);
      if (row.newPrice !== undefined) data.sellingPrice = row.newPrice.toFixed(2);

      if (row.addStock !== undefined) {
        data.currentStock = { increment: row.addStock };
      }

      // selling <= mrp must hold after mixing CSV prices with stored ones.
      const finalMrp = row.newMrp ?? Number(variant.mrp);
      const finalPrice = row.newPrice ?? Number(variant.sellingPrice);
      if (finalPrice > finalMrp) {
        errors.push({
          sku: row.sku,
          error: `Combined prices break selling (${finalPrice}) <= mrp (${finalMrp})`,
        });
        continue;
      }

      await tx.productVariant.update({ where: { id: variant.id }, data });
      if (row.addStock !== undefined) {
        await tx.stockMovement.create({
          data: {
            variantId: variant.id,
            changeQty: row.addStock,
            reason: "RESTOCK",
            note: "Bulk CSV import",
            createdBy: session.uid,
          },
        });
      }
      count++;
    }
    return count;
    },
      { timeout: 20000, maxWait: 10000 },
    );

  return NextResponse.json({ updatedCount, skippedSkus, errors });
});
