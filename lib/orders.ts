import "server-only";
import { prisma } from "./prisma";

/**
 * Invoice numbers are INV-<YYYY>-<00001..>, sequential per year. The unique
 * constraint is the real guard; on a rare concurrent clash the caller
 * retries once with the next number.
 */
export function nextInvoiceNumber(lastNumber: string | null): string {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  let seq = 0;
  if (lastNumber && lastNumber.startsWith(prefix)) {
    seq = parseInt(lastNumber.slice(prefix.length), 10) || 0;
  }
  return `${prefix}${String(seq + 1).padStart(5, "0")}`;
}

export async function generateInvoiceNumber() {
  const last = await prisma.order.findFirst({
    where: { invoiceNumber: { startsWith: `INV-${new Date().getFullYear()}-` } },
    orderBy: { invoiceNumber: "desc" },
    select: { invoiceNumber: true },
  });
  return nextInvoiceNumber(last?.invoiceNumber ?? null);
}

/** India is UTC+5:30 with no DST; "today" for reports means the IST calendar day. */
export function istDayStart(now = new Date()): Date {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 3600 * 1000);
}
