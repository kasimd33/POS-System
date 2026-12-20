// All money math happens in integer paise to keep GST splits exact.
// Every API input arrives as a rupee decimal string/number and is
// converted before any arithmetic touches it.

export function rupeesToPaise(v: number | string | { toString(): string }): number {
  const n = typeof v === "number" ? v : parseFloat(v.toString());
  return Math.round(n * 100);
}

export function paiseToRupees(p: number): number {
  return p / 100;
}

export function decimalToRupees(v: number | string | { toString(): string }): number {
  return typeof v === "number" ? v : parseFloat(v.toString());
}

export function formatRupees(p: number): string {
  return (p / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
