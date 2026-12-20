"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";
import type { SettingsDto } from "@/lib/types";

const FIELDS: { key: keyof SettingsDto; label: string; hint?: string; type?: string }[] = [
  { key: "storeName", label: "Store name" },
  { key: "gstin", label: "GSTIN", hint: "Printed on every receipt" },
  { key: "address", label: "Address" },
  { key: "phone", label: "Store phone" },
  { key: "upiId", label: "UPI ID (VPA)", hint: "e.g. vastra@okhdfcbank — used to build the payment QR" },
  { key: "returnWindowDays", label: "Return window (days)", type: "number" },
  { key: "managerDiscountCap", label: "Manager discount cap (%)", type: "number" },
  { key: "deadStockDays", label: "Dead stock window (days)", type: "number" },
  { key: "apparelGstThreshold", label: "GST slab threshold (₹ per piece)", type: "number", hint: "At or below = low rate, above = high rate" },
  { key: "gstLowRate", label: "GST rate below threshold (%)", type: "number" },
  { key: "gstHighRate", label: "GST rate above threshold (%)", type: "number" },
  { key: "receiptFooter", label: "Receipt footer / policy line" },
];

export default function SettingsPage() {
  const [form, setForm] = useState<Partial<SettingsDto>>({});
  const [status, setStatus] = useState("");

  useEffect(() => {
    api<{ settings: SettingsDto }>("/api/settings").then((r) => setForm(r.settings)).catch(() => {});
  }, []);

  async function save() {
    setStatus("");
    try {
      const numericKeys = ["returnWindowDays", "managerDiscountCap", "deadStockDays", "apparelGstThreshold", "gstLowRate", "gstHighRate"];
      const payload = { ...form };
      for (const k of numericKeys) {
        (payload as Record<string, unknown>)[k] = Number((form as Record<string, unknown>)[k] ?? 0);
      }
      await api("/api/settings", { method: "PUT", body: JSON.stringify(payload) });
      setStatus("Saved.");
      setTimeout(() => setStatus(""), 2000);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not save");
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="text-xl font-semibold">Store settings</h1>
        <p className="mt-1 text-sm text-ink-soft">Tax slabs, receipt identity, and policy knobs live here.</p>

        <div className="mt-5 space-y-3 rounded-2xl border border-hairline bg-white p-5">
          {FIELDS.map((f) => (
            <label key={f.key} className="block">
              <span className="mb-1 block text-sm font-medium text-ink-soft">{f.label}</span>
              {f.key === "address" || f.key === "receiptFooter" ? (
                <textarea
                  rows={2}
                  value={String(form[f.key] ?? "")}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className="w-full rounded-xl border border-hairline px-3 py-2 text-sm outline-none focus:border-ink"
                />
              ) : (
                <input
                  type={f.type ?? "text"}
                  value={String(form[f.key] ?? "")}
                  onChange={(e) => setForm({ ...form, [f.key]: f.type === "number" ? Number(e.target.value.replace(/[^\d.]/g, "")) : e.target.value })}
                  className="w-full rounded-xl border border-hairline px-3 py-2 text-sm outline-none focus:border-ink"
                />
              )}
              {f.hint && <span className="mt-0.5 block text-xs text-ink-soft">{f.hint}</span>}
            </label>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button onClick={save} className="rounded-xl bg-ink px-5 py-2.5 text-sm font-medium text-white">
            Save settings
          </button>
          {status && <span className="text-sm text-ink-soft">{status}</span>}
        </div>
      </main>
    </Shell>
  );
}
