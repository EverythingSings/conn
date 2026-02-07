"use client";

import { useState, useEffect } from "react";
import type { ShipState } from "@/lib/runtime";

interface StatusBarProps {
  state: ShipState;
}

function useClock() {
  const [time, setTime] = useState("--:--:--");

  useEffect(() => {
    const tick = () => setTime(new Date().toISOString().slice(11, 19));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return time;
}

export function StatusBar({ state }: StatusBarProps) {
  const time = useClock();

  return (
    <header className="flex items-center justify-between px-4 py-2 border-b border-trim bg-bulkhead text-[0.625rem] uppercase tracking-[0.2em]" data-testid="status-bar">
      <div className="flex items-center gap-4">
        <span className="text-phosphor glow-text font-semibold tracking-[0.3em]">
          SHIP
        </span>
        <span className="text-phosphor-dim">
          PWR:{" "}
          <span
            className={
              state.power === "online"
                ? "text-phosphor"
                : state.power === "standby"
                  ? "text-amber"
                  : "text-alert"
            }
          >
            {state.power.toUpperCase()}
          </span>
        </span>
      </div>

      <div className="flex items-center gap-6 text-phosphor-dim">
        <span>
          HDG {String(state.heading.azimuth).padStart(3, "0")}&deg;/
          {state.heading.elevation >= 0 ? "+" : ""}
          {state.heading.elevation}&deg;
        </span>
        <span>
          POS {state.position.x.toFixed(0)}/{state.position.y.toFixed(0)}/{state.position.z.toFixed(0)}
        </span>
        <span>VEL {state.velocity.toFixed(1)} m/s</span>
        <span>
          SHD{" "}
          <span
            className={
              state.shields > 60
                ? "text-phosphor"
                : state.shields > 25
                  ? "text-amber"
                  : "text-alert"
            }
          >
            {state.shields}%
          </span>
        </span>
        <span className="text-phosphor-dim">
          {time}Z
        </span>
      </div>
    </header>
  );
}
