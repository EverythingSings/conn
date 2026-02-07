"use client";

import { useEffect, useRef } from "react";

/** Shared hook for requestAnimationFrame loops.
 *  Caps dt at 0.1s to handle tab-blur. Uses ref for callback to avoid re-subscribing. */
export function useAnimationFrame(
  callback: (dt: number) => void,
  active: boolean
) {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  useEffect(() => {
    if (!active) return;

    let prev = performance.now();
    let raf = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - prev) / 1000, 0.1);
      prev = now;
      cbRef.current(dt);
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
