"use client";

import { AnimatePresence, motion, type TargetAndTransition } from "framer-motion";
import { useEffect } from "react";
import type { ReactNode } from "react";

/**
 * Shared motion vocabulary. Crisp and snappy: micro-interactions land in
 * 150-200ms, surfaces in 250-350ms, and everything rides the same ease-out
 * curve on transform/opacity only so the counter terminal stays at 60fps.
 */
export const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const TAP = { scale: 0.97 };
export const HOVER_LIFT = { y: -1 };

export function Pressable({
  children,
  className,
  onClick,
  disabled,
  type,
  whileHover,
  layoutId,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  whileHover?: TargetAndTransition;
  layoutId?: string;
}) {
  return (
    <motion.button
      type={type ?? "button"}
      layoutId={layoutId}
      className={className}
      onClick={onClick}
      disabled={disabled}
      whileHover={disabled ? undefined : (whileHover ?? HOVER_LIFT)}
      whileTap={disabled ? undefined : TAP}
      transition={{ duration: 0.16, ease: EASE }}
    >
      {children}
    </motion.button>
  );
}

/**
 * Backdrop fades, panel rises 10px with a slight scale. Exit animations run
 * because callers render <Modal open={...}> instead of conditionally
 * mounting their own markup.
 */
export function Modal({
  open,
  onClose,
  children,
  widthClass = "max-w-md",
  showClose = true,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  widthClass?: string;
  /** Set false when the modal body already renders its own close control. */
  showClose?: boolean;
}) {
  // Every modal closes on Escape — a standard counter habit.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE }}
          onClick={onClose}
        >
          <motion.div
            className={`relative card w-full ${widthClass} p-6 shadow-2xl`}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
          >
            {showClose && (
              <button
                aria-label="Close"
                onClick={onClose}
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-canvas hover:text-ink"
              >
                ✕
              </button>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Stagger container for grids/sections; pair with <StaggerItem>. */
export const staggerParent = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035 } },
};

export const staggerChild = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
};

export function StaggerParent({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={staggerParent}
      initial="hidden"
      animate="show"
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={staggerChild}>
      {children}
    </motion.div>
  );
}
