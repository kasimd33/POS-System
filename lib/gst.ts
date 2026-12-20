import { rupeesToPaise } from "./money";

export interface TaxSplit {
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
}

/**
 * Prices are GST-inclusive MRP-style. Back out the embedded tax and split
 * it evenly into CGST/SGST (intra-state sale). The odd paise, when the
 * tax can't be halved cleanly, goes to SGST so the two halves always sum
 * back to the total tax.
 */
export function splitGstInclusive(
  lineTotalRupees: number | string | { toString(): string },
  gstRate: number,
): TaxSplit {
  const lineTotalPaise = rupeesToPaise(lineTotalRupees);
  const divisor = 1 + gstRate / 100;
  const taxablePaise = Math.round(lineTotalPaise / divisor);
  const taxPaise = lineTotalPaise - taxablePaise;
  const cgstPaise = Math.floor(taxPaise / 2);
  const sgstPaise = taxPaise - cgstPaise;
  return { taxablePaise, taxPaise, cgstPaise, sgstPaise };
}

/** Apparel slab: 5% up to the per-piece threshold, 12% above it. */
export function apparelGstRate(
  unitPriceRupees: number | string,
  thresholdRupees: number,
  lowRate: number,
  highRate: number,
): number {
  const price = typeof unitPriceRupees === "string" ? parseFloat(unitPriceRupees) : unitPriceRupees;
  return price <= thresholdRupees ? lowRate : highRate;
}
