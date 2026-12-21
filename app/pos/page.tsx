"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Pressable } from "@/components/motion/primitives";
import { Chip } from "@/components/pos/ShiftPanel";
import { useCart } from "@/lib/cart";
import { Shell } from "@/components/Shell";
import { CatalogPane } from "@/components/pos/CatalogPane";
import { CartPane } from "@/components/pos/CartPane";
import { CheckoutModal } from "@/components/pos/CheckoutModal";
import { ReceiptModal, ReceiptView } from "@/components/pos/Receipt";
import { ShiftBar, type ShiftInfo } from "@/components/pos/ShiftPanel";
import { HeldList } from "@/components/pos/HeldList";
import { useBarcodeScanner } from "@/components/useBarcodeScanner";
import { Sparkline } from "@/components/charts/Sparkline";
import { AnimatePresence, motion } from "framer-motion";
import { EASE } from "@/components/motion/primitives";
import { api, inr } from "@/lib/client";
import { offlineDb } from "@/lib/offline-db";
import type { OrderDto, SettingsDto } from "@/lib/types";

interface TodayBrief {
  revenue: number;
  orderCount: number;
  deltaPct: number | null;
  week: { label: string; revenue: number; orders: number }[];
}

export default function PosPage() {
  const [settings, setSettings] = useState<SettingsDto | null>(null);
  const [brief, setBrief] = useState<TodayBrief | null>(null);
  const [shift, setShift] = useState<ShiftInfo | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [receipt, setReceipt] = useState<{ order: OrderDto; offline: boolean } | null>(null);
  const [heldOpen, setHeldOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean; at: number } | null>(null);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [cashierName, setCashierName] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<string | null>(null);
  const [outboxCount, setOutboxCount] = useState(0);
  const [heldCount, setHeldCount] = useState(0);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    api<{ settings: SettingsDto }>("/api/settings").then((r) => setSettings(r.settings)).catch(() => {});
    api<{ shift: ShiftInfo | null }>("/api/shifts/current").then((r) => setShift(r.shift)).catch(() => {});
    api<TodayBrief>("/api/reports/today").then(setBrief).catch(() => {});
    api<{ role: string }>("/api/auth/me")
      .then((m) =>
        setCashierName(m.role === "ADMIN" ? "Admin" : m.role === "MANAGER" ? "Manager" : "Staff"),
      )
      .catch(() => {});
    // Clock is client-only: a server-rendered time would mismatch hydration.
    const t = setTimeout(() => setNow(new Date()), 0);
    return () => clearTimeout(t);
  }, []);

  const notify = useCallback((msg: string, ok: boolean) => {
    setToast({ msg, ok, at: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.at >= 2200 ? null : t)), 2400);
  }, []);

    const refreshCounters = useCallback(async () => {
    try {
      setOutboxCount(await offlineDb.outbox.count());
    } catch {
      /* dexie unavailable — counters stay stale */
    }
    try {
      const r = await api<{ orders: unknown[] }>("/api/orders?status=HELD");
      setHeldCount(r.orders.length);
    } catch {
      /* offline — held count stays stale */
    }
  }, []);

  const syncOutbox = useCallback(async () => {
    const queued = await offlineDb.outbox.toArray();
    for (const entry of queued) {
      try {
        await api("/api/orders", { method: "POST", body: JSON.stringify(entry.payload) });
        await offlineDb.outbox.delete(entry.localRefId);
        await refreshCounters();
        notify(`Synced offline sale`, true);
      } catch (err) {
        if (navigator.onLine && err instanceof Error && !/fetch|network/i.test(err.message)) {
          await offlineDb.outbox.delete(entry.localRefId);
          notify(`Offline sale failed to sync: ${err.message}`, false);
        }
      }
    }
  }, [notify, refreshCounters]);

  useEffect(() => {
    // deferred a tick — the setStates inside all follow awaits
    const t = setTimeout(refreshCounters, 0);
    return () => clearTimeout(t);
  }, [refreshCounters]);

  useEffect(() => {
    const onOnline = () => syncOutbox();
    window.addEventListener("online", onOnline);
    const timer = setInterval(() => navigator.onLine && syncOutbox(), 120000);
    return () => {
      window.removeEventListener("online", onOnline);
      clearInterval(timer);
    };
  }, [syncOutbox]);

  const onScan = useCallback(
    async (code: string) => {
      if (!settings) return;
      try {
        const { variant } = await api<{
          variant: {
            id: string;
            sku: string;
            size: string;
            color: string;
            sellingPrice: string;
            mrp: string;
            effectivePrice?: string;
            product: { name: string; taxRateOverride: number | null } | null;
          };
        }>(`/api/variants/scan/${encodeURIComponent(code)}`);
        if (!variant.product) return;
        const chargeable = Number(variant.effectivePrice ?? variant.sellingPrice);
        setLastScan(variant.sku);
        useCart.getState().addVariant({
          id: variant.id,
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          sellingPrice: chargeable,
          mrp: variant.mrp,
          taxRate:
            variant.product.taxRateOverride ??
            (chargeable <= settings.apparelGstThreshold
              ? settings.gstLowRate
              : settings.gstHighRate),
          productName: variant.product.name,
        }, "scan");
        notify(`${variant.product.name} · ${variant.color} ${variant.size}`, true);
      } catch (err) {
        notify(err instanceof Error ? err.message : "Scan failed", false);
      }
    },
    [settings, notify],
  );

  useBarcodeScanner(onScan, !!shift);

  const greeting = now
    ? now.getHours() < 12
      ? "Good morning"
      : now.getHours() < 17
        ? "Good afternoon"
        : "Good evening"
    : null;

  return (
    <Shell>
      <div className="px-4 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold leading-tight">{greeting ? `${greeting}, ${cashierName ?? "counter"}` : "…"}</h1>
            <p className="text-xs text-ink-soft">
              {now?.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
              {" · "}
              <span className={online ? "" : "font-semibold text-bad"}>
                {online ? "Terminal online" : "Offline — sales will queue"}
              </span>
            </p>
          </div>
          {brief && (
            <div
              className="flex items-center gap-3 rounded-2xl px-3.5 py-2 text-white"
              style={{ background: "linear-gradient(135deg, #26262b 0%, #111110 55%)" }}
            >
              <div>
                <p className="text-[10px] font-medium text-white/60">Today&apos;s sales</p>
                <p className="text-base font-bold leading-tight">₹{inr(brief.revenue)}</p>
              </div>
              {brief.deltaPct !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    brief.deltaPct >= 0 ? "pill-good" : "bg-bad-soft text-bad"
                  }`}
                >
                  {brief.deltaPct >= 0 ? "+" : ""}
                  {brief.deltaPct.toFixed(1)}%
                </span>
              )}
              <div className="w-20 opacity-90">
                <Sparkline data={brief.week} stroke="#ffffff" height={30} />
              </div>
            </div>
          )}
        </div>
      </div>

      <ShiftBar>
        <Chip>
          <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-good" />
          Scanner ready
        </Chip>
        {lastScan && (
          <Chip label="Last scan">{lastScan}</Chip>
        )}
        <Chip warn={outboxCount > 0}>
          Queued offline: {outboxCount}
        </Chip>
        {outboxCount > 0 && (
          <Pressable
            onClick={() => syncOutbox()}
            whileHover={{ y: 0 }}
            className="h-7 rounded-full bg-warn-soft px-3 text-[11px] font-bold text-[#8a6116]"
          >
            Retry sync
          </Pressable>
        )}
      </ShiftBar>
      <main className="grid flex-1 grid-cols-[1fr_420px] overflow-hidden" style={{ height: "calc(100dvh - 168px)" }}>
        {settings && <CatalogPane settings={settings} />}
        {settings && (
          <div className="flex flex-col">
            <CartPane
              onCheckout={() => setCheckout(true)}
              onHeld={(msg, ok) => {
                notify(msg, ok);
                refreshCounters();
              }}
              onOpenHeld={() => setHeldOpen(true)}
              heldCount={heldCount}
              onHeldClosed={() => setHeldCount(0)}
              shiftOpen={shift !== null}
            />
          </div>
        )}
      </main>

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.at}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: EASE }}
            className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-lg ${
              toast.ok ? "bg-ink" : "bg-bad"
            }`}
          >
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {settings && (
        <CheckoutModal
          open={checkout}
          settings={settings}
          customerCredit={useCart.getState().customerCredit}
          onClose={() => setCheckout(false)}
          onCompleted={(order, offline) => {
            setCheckout(false);
            setReceipt({ order, offline });
          }}
        />
      )}

      {receipt && settings && (
        <>
          <ReceiptModal
            order={receipt.order}
            settings={settings}
            offline={receipt.offline}
            onClose={() => setReceipt(null)}
          />
          <ReceiptView order={receipt.order} settings={settings} offline={receipt.offline} />
        </>
      )}

      <HeldList open={heldOpen} onClose={() => setHeldOpen(false)} onResumed={(msg) => notify(msg, true)} />
    </Shell>
  );
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}
