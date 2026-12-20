"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { api, ApiError } from "@/lib/client";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { Modal, Pressable, EASE } from "@/components/motion/primitives";

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Owner",
  MANAGER: "Manager",
  CASHIER: "Cashier",
};

export function EntryScreen({ user }: { user: { name: string; role: string } }) {
  const router = useRouter();
  const [shiftOpen, setShiftOpen] = useState<boolean | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ shift: unknown | null }>("/api/shifts/current")
      .then((r) => setShiftOpen(r.shift !== null))
      .catch(() => setShiftOpen(null));
  }, []);

  const quickSwitch = useCallback(
    async (code: string) => {
      setBusy(true);
      setPinError("");
      try {
        await api("/api/auth/pin-switch", { method: "POST", body: JSON.stringify({ pin: code }) });
        setPin("");
        setPinOpen(false);
        router.refresh(); // re-renders the server entry screen as the new user
      } catch (err) {
        setPinError(err instanceof ApiError ? err.message : "PIN rejected");
        setBusy(false);
      }
    },
    [router],
  );

  return (
    <MotionProvider>
      <main className="flex min-h-dvh flex-col items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: EASE }}
          className="w-full max-w-md text-center"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink text-2xl font-extrabold text-white">
            B
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">BSmart POS</h1>
          <p className="mt-1 text-sm text-ink-soft">BSmart Retail · Counter Terminal</p>

          {/* telemetry pill: who is on the counter and whether the drawer is open */}
          <div className="mx-auto mt-5 flex w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-hairline bg-white py-1.5 pl-2 pr-4 text-sm">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">
              {user.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
            </span>
            <span className="font-semibold">{user.name}</span>
            <span className="text-xs text-ink-soft">{ROLE_LABEL[user.role] ?? user.role}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                shiftOpen === null
                  ? "bg-canvas text-ink-soft"
                  : shiftOpen
                    ? "pill-good"
                    : "bg-warn-soft text-[#8a6116]"
              }`}
            >
              {shiftOpen === null ? "…" : shiftOpen ? "SHIFT OPEN" : "SHIFT CLOSED"}
            </span>
          </div>

          <div className="mt-7 space-y-3">
            <Pressable
              onClick={() => router.push("/pos")}
              className="btn-primary w-full py-3.5 text-base"
            >
              Open POS
            </Pressable>
            <p className="text-xs text-ink-soft">
              {shiftOpen === false
                ? "Shift is closed — you'll need to open the register before billing."
                : shiftOpen
                  ? "Shift is open — you can start billing right away."
                  : "Checking register state…"}
            </p>

            <button
              onClick={() => setPinOpen(true)}
              className="w-full rounded-full border border-hairline bg-white py-3 text-sm font-semibold text-ink-soft hover:bg-black/5"
            >
              PIN Quick-Switch
            </button>
            <p className="text-xs text-ink-soft">
              Swap the terminal to another staff member without a full sign-out.
            </p>
          </div>
        </motion.div>

        <Modal open={pinOpen} onClose={() => setPinOpen(false)} widthClass="max-w-xs">
          <h3 className="mb-3 text-lg font-bold">PIN Quick-Switch</h3>
          <input
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              setPin(v);
              if (v.length === 4 && !busy) quickSwitch(v);
            }}
            onKeyDown={(e) => e.key === "Enter" && pin.length === 4 && !busy && quickSwitch(pin)}
            className="w-full rounded-xl border border-hairline bg-canvas py-3 text-center text-2xl font-bold tracking-[0.5em] outline-none focus:border-ink"
            placeholder="••••"
            autoFocus
          />
          {pinError && <p className="mt-3 text-center text-sm font-medium text-bad">{pinError}</p>}
          <p className="mt-3 text-center text-xs text-ink-soft">Enter your 4-digit staff PIN — auto-submits.</p>
        </Modal>
      </main>
    </MotionProvider>
  );
}
