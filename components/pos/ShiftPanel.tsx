"use client";

import { useEffect, useState } from "react";
import { api, inr } from "@/lib/client";
import { Modal as SharedModal, Pressable } from "@/components/motion/primitives";

export interface ShiftInfo {
  id: string;
  openedAt: string;
  openingCash: string;
  salesCount: number;
  salesTotal: number;
  cashTotal: number;
}

export function ShiftBar({ children }: { children?: React.ReactNode }) {
  const [shift, setShift] = useState<ShiftInfo | null>(null);
  const [showOpen, setShowOpen] = useState(false);
  const [showClose, setShowClose] = useState(false);
  const [openingCash, setOpeningCash] = useState("");
  const [actualCash, setActualCash] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ shift: ShiftInfo | null }>("/api/shifts/current")
      .then((res) => setShift(res.shift))
      .catch(() => {});
  }, []);

  async function open() {
    setError("");
    try {
      const res = await api<{ shift: { id: string } }>("/api/shifts/open", {
        method: "POST",
        body: JSON.stringify({ openingCash: Number(openingCash) || 0 }),
      });
      setShift({ id: res.shift.id, openedAt: new Date().toISOString(), openingCash: openingCash, salesCount: 0, salesTotal: 0, cashTotal: 0 });
      setShowOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open shift");
    }
  }

  async function close() {
    setError("");
    try {
      const res = await api<{ shift: { variance: string; expectedCash: string } }>("/api/shifts/close", {
        method: "POST",
        body: JSON.stringify({ actualCash: Number(actualCash) || 0 }),
      });
      const v = Number(res.shift.variance);
      setResult(
        `Shift closed. Expected ₹${inr(res.shift.expectedCash)}, counted ₹${inr(actualCash)} — variance ${
          v === 0 ? "nil" : `₹${inr(Math.abs(v))} ${v > 0 ? "over" : "short"}`
        }.`,
      );
      setShift(null);
      setShowClose(false);
      setActualCash("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close shift");
    }
  }

  return (
    <>
      <div className="mx-4 mt-2 flex flex-wrap items-center gap-2 rounded-2xl border border-hairline bg-white px-3 py-1.5 text-xs">
        {shift ? (
          <>
            <Chip>
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-good" />
              Shift open · {new Date(shift.openedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </Chip>
            <Chip label="Float">₹{inr(shift.openingCash)}</Chip>
            <Chip label="Cash drawer">₹{inr(Number(shift.openingCash) + shift.cashTotal)}</Chip>
          </>
        ) : (
          <Chip warn>
            No open shift — billing locked until the register is opened
          </Chip>
        )}
        {children}
        <span className="flex-1" />
        {result && <span className="text-ink-soft">{result}</span>}
        {shift ? (
          <Pressable onClick={() => setShowClose(true)} className="btn-primary h-9 px-4 text-xs">
            Close shift
          </Pressable>
        ) : (
          <Pressable onClick={() => setShowOpen(true)} className="btn-primary h-9 px-4 text-xs">
            Open shift
          </Pressable>
        )}
      </div>

      <Modal open={showOpen} title="Open register" onClose={() => setShowOpen(false)} widthClass="max-w-sm">
          <label className="block text-sm text-ink-soft">Opening cash in drawer (₹)</label>
          <input
            inputMode="decimal"
            value={openingCash}
            onChange={(e) => setOpeningCash(e.target.value)}
            className="money mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-lg"
            placeholder="e.g. 2000"
            autoFocus
          />
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <Pressable onClick={open} className="mt-4 w-full rounded-full bg-ink py-2.5 font-semibold text-white">
            Open shift
          </Pressable>
      </Modal>

      <Modal open={showClose && shift !== null} title="Close register" onClose={() => setShowClose(false)} widthClass="max-w-sm">
          {shift && (
            <>
          <p className="text-sm text-ink-soft">
            Cash expected in drawer: <strong className="money">₹{inr(Number(shift.openingCash) + shift.cashTotal)}</strong>{" "}
            (float ₹{inr(shift.openingCash)} + cash sales ₹{inr(shift.cashTotal)})
          </p>
          <label className="mt-3 block text-sm text-ink-soft">Counted cash (₹)</label>
          <input
            inputMode="decimal"
            value={actualCash}
            onChange={(e) => setActualCash(e.target.value)}
            className="money mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-lg"
            autoFocus
          />
          {actualCash !== "" && (
            <p className="mt-2 text-sm text-ink-soft">
              Variance: ₹{inr((Number(actualCash) || 0) - (Number(shift.openingCash) + shift.cashTotal))}
            </p>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <Pressable onClick={close} className="mt-4 w-full rounded-full bg-ink py-2.5 font-semibold text-white">
            Close shift
          </Pressable>
            </>
          )}
      </Modal>
    </>
  );
}

function Modal({
  open,
  title,
  children,
  onClose,
  widthClass,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  widthClass?: string;
}) {
  return (
    <SharedModal open={open} onClose={onClose} widthClass={widthClass} showClose={false}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-bold">{title}</h3>
        <button onClick={onClose} className="text-ink-soft hover:text-ink">
          ✕
        </button>
      </div>
      {children}
    </SharedModal>
  );
}

export function Chip({
  children,
  label,
  warn,
}: {
  children: React.ReactNode;
  label?: string;
  warn?: boolean;
}) {
  return (
    <span
      className={`flex h-7 items-center gap-1 rounded-full px-2.5 font-semibold ${
        warn ? "bg-warn-soft text-[#8a6116]" : "bg-canvas text-ink-soft"
      }`}
    >
      {label && <span className="font-medium">{label}</span>}
      <span className="money text-ink">{children}</span>
    </span>
  );
}
