"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/client";
import { motion } from "framer-motion";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { Pressable } from "@/components/motion/primitives";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"password" | "pin">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      router.push("/pos");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function submitPin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/pin-switch", { method: "POST", body: JSON.stringify({ pin }) });
      router.push("/pos");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "PIN rejected");
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <MotionProvider>
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-ink">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round">
              <path d="M5 8 L12 3 L19 8 L21 13 L12 21 L3 13 Z" />
              <path d="M5 8 L12 12 L19 8 M12 12 V21" />
            </svg>
          </div>
          <h1 className="text-xl font-bold">BSmart POS</h1>
          <p className="mt-1 text-sm text-ink-soft">BSmart Retail · Billing Terminal</p>
        </div>

        <div className="card p-6">
          <div className="mb-5 grid grid-cols-2 rounded-full bg-canvas p-1 text-sm font-semibold">
            {(["password", "pin"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`relative rounded-full py-1.5 ${mode === m ? "text-white" : "text-ink-soft"}`}
              >
                {mode === m && (
                  <motion.span
                    layoutId="login-mode"
                    className="absolute inset-0 rounded-full bg-ink"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{m === "password" ? "Staff login" : "Counter PIN"}</span>
              </button>
            ))}
          </div>

          {mode === "password" ? (
            <form onSubmit={submitPassword} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-sm outline-none focus:border-ink"
                  autoFocus
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-sm outline-none focus:border-ink"
                />
              </div>
              <Pressable disabled={busy} type="submit" className="btn-primary w-full py-2.5 text-sm disabled:opacity-50">
                {busy ? "Signing in…" : "Sign in"}
              </Pressable>
            </form>
          ) : (
            <form onSubmit={submitPin} className="space-y-4">
              <p className="text-sm text-ink-soft">Switch the terminal to your cashier session.</p>
              <input
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                className="w-full rounded-xl border border-hairline bg-canvas py-3 text-center text-2xl font-bold tracking-[0.5em] outline-none focus:border-ink"
                placeholder="••••"
                autoFocus
              />
              <Pressable disabled={busy || pin.length !== 4} type="submit" className="btn-primary w-full py-2.5 text-sm disabled:opacity-50">
                Unlock terminal
              </Pressable>
            </form>
          )}

          {error && <p className="mt-4 text-center text-sm font-medium text-bad">{error}</p>}
        </div>
      </div>
    </main>
    </MotionProvider>
  );
}
