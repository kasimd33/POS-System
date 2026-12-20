"use client";

import { useEffect, useRef } from "react";

/**
 * Keyboard-wedge listener. USB/Bluetooth scanners type the code in a burst
 * (well under 100ms between keys) and finish with Enter. Human typing never
 * matches that cadence, so we only fire the callback for genuine scans.
 * Runs at window level so the scanner works no matter which control
 * has focus.
 */
export function useBarcodeScanner(onScan: (code: string) => void, enabled = true) {
  const bufRef = useRef("");
  const lastKeyRef = useRef(0);
  const cbRef = useRef(onScan);

  useEffect(() => {
    cbRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    function onKeyDown(e: KeyboardEvent) {
      const now = performance.now();
      const gap = now - lastKeyRef.current;
      lastKeyRef.current = now;

      if (e.key === "Enter") {
        const code = bufRef.current;
        bufRef.current = "";
        if (code.length >= 6 && gap < 400) {
          cbRef.current(code);
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (gap < 100) {
          bufRef.current += e.key;
        } else {
          bufRef.current = e.key;
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
