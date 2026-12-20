"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { api } from "@/lib/client";
import { RegisterSW } from "./RegisterSW";
import { MotionProvider } from "./motion/MotionProvider";
import { Pressable } from "./motion/primitives";

export interface Me {
  uid: string;
  name: string;
  role: "ADMIN" | "MANAGER" | "CASHIER";
}

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Owner",
  MANAGER: "Manager",
  CASHIER: "Cashier",
};

export function Shell({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    api<Me>("/api/auth/me").then(setMe).catch(() => router.push("/login"));
  }, [router]);

  const links = [
    { href: "/pos", label: "Billing" },
    { href: "/reports", label: "Analytics" },
    ...(me && me.role !== "CASHIER" ? [{ href: "/exchange", label: "Exchange" }] : []),
    ...(me && me.role !== "CASHIER"
      ? [
          { href: "/admin/inventory", label: "Inventory" },
          { href: "/admin/products", label: "Catalog" },
        ]
      : []),
    ...(me?.role === "ADMIN" ? [{ href: "/admin/settings", label: "Settings" }] : []),
  ];

  if (!me) {
    return <div className="flex min-h-dvh items-center justify-center text-ink-soft">Loading…</div>;
  }

  const initials = me.name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <MotionProvider>
    <div className="flex min-h-dvh flex-col">
      <RegisterSW />
      <header className="flex items-center gap-2 px-4 pt-3">
        <div className="flex flex-1 items-center gap-1 overflow-x-auto">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`relative whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${
                pathname === l.href ? "text-white" : "text-ink-soft hover:bg-black/5"
              }`}
            >
              {pathname === l.href && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-full bg-ink"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">{l.label}</span>
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-hairline bg-white py-1 pl-1 pr-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">
              {initials}
            </span>
            <span className="text-sm">
              <span className="font-semibold">{me.name.split(" ")[0]}</span>
              <span className="ml-1.5 text-xs text-ink-soft">{ROLE_LABEL[me.role]}</span>
            </span>
          </div>
          <span className="mx-1 h-6 w-px bg-hairline" aria-hidden />
          <Pressable
            onClick={async () => {
              await api("/api/auth/logout", { method: "POST" }).catch(() => {});
              router.push("/login");
            }}
            className="rounded-full border border-hairline px-3.5 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5"
          >
            Sign out
          </Pressable>
        </div>
      </header>
      {children}
    </div>
    </MotionProvider>
  );
}
