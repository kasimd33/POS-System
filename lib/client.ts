"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, (body as { error?: string }).error ?? res.statusText, (body as { code?: string }).code ?? "UNKNOWN");
  }
  return body as T;
}

/** Decimal columns arrive as strings; use this anywhere a money value is read. */
export function num(v: number | string | null | undefined): number {
  return typeof v === "number" ? v : parseFloat(v ?? "0") || 0;
}

export function inr(v: number | string | null | undefined): string {
  return num(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
