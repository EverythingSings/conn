"use client";

import { Panel } from "./Panel";
import type { ShipState } from "@/lib/runtime";

interface TrackerPanelProps {
  position: ShipState["position"];
  heading: ShipState["heading"];
  velocity: number;
}

function formatCoord(n: number): string {
  const sign = n >= 0 ? "+" : "-";
  const abs = Math.abs(n);
  const whole = Math.floor(abs).toString().padStart(5, "0");
  const frac = (abs % 1).toFixed(1).slice(2);
  return `${sign}${whole}.${frac}`;
}

const GRID_SIZE = 20;

export function TrackerPanel({ position, heading, velocity }: TrackerPanelProps) {
  const offsetX = -(position.x % GRID_SIZE);
  const offsetZ = -(position.z % GRID_SIZE);

  // Heading line direction (azimuth only for top-down XZ)
  const az = (heading.azimuth * Math.PI) / 180;
  const lineLen = 44;
  const lineX = Math.sin(az) * lineLen;
  const lineZ = -Math.cos(az) * lineLen; // SVG Y is inverted

  const range = Math.sqrt(
    position.x ** 2 + position.y ** 2 + position.z ** 2
  );

  return (
    <Panel label="Tracker">
      <div className="flex flex-col items-center gap-2">
        {/* Radar grid — top-down XZ */}
        <div
          className="relative w-[120px] h-[120px] overflow-hidden border border-trim"
          style={{
            backgroundImage:
              `repeating-linear-gradient(90deg, var(--color-trim) 0 1px, transparent 1px ${GRID_SIZE}px),` +
              `repeating-linear-gradient(0deg, var(--color-trim) 0 1px, transparent 1px ${GRID_SIZE}px)`,
            backgroundPosition: `${offsetX}px ${offsetZ}px`,
          }}
        >
          <svg
            className="absolute inset-0 w-full h-full"
            viewBox="0 0 120 120"
          >
            {/* Crosshair */}
            <line x1="60" y1="0" x2="60" y2="120" stroke="var(--color-trim)" strokeWidth="0.5" strokeDasharray="2 4" />
            <line x1="0" y1="60" x2="120" y2="60" stroke="var(--color-trim)" strokeWidth="0.5" strokeDasharray="2 4" />

            {/* Heading line */}
            <line
              x1="60"
              y1="60"
              x2={60 + lineX}
              y2={60 + lineZ}
              stroke="var(--color-phosphor-dim)"
              strokeWidth="1"
            />

            {/* Ship dot */}
            <circle cx="60" cy="60" r="3" fill="var(--color-phosphor)" />
            <circle cx="60" cy="60" r="5" fill="none" stroke="var(--color-phosphor-glow)" strokeWidth="1" />
          </svg>
        </div>

        {/* Scale label */}
        <div className="text-[0.5rem] text-phosphor-dim uppercase tracking-widest">
          {GRID_SIZE} u/div
          {velocity !== 0 && (
            <span className="text-phosphor ml-2">{velocity > 0 ? "FWD" : "REV"}</span>
          )}
        </div>

        {/* Coordinate readout */}
        <div className="text-xs font-mono space-y-0.5 w-full">
          <div>
            <span className="text-phosphor-dim">POS X </span>
            <span className="glow-text">{formatCoord(position.x)}</span>
          </div>
          <div>
            <span className="text-phosphor-dim">    Y </span>
            <span className="glow-text">{formatCoord(position.y)}</span>
          </div>
          <div>
            <span className="text-phosphor-dim">    Z </span>
            <span className="glow-text">{formatCoord(position.z)}</span>
          </div>
          <div className="pt-1 border-t border-trim">
            <span className="text-phosphor-dim">RNG   </span>
            <span className="glow-text">{formatCoord(range)}</span>
          </div>
        </div>
      </div>
    </Panel>
  );
}
