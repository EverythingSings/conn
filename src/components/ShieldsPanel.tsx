"use client";

import { useMemo } from "react";
import { Panel } from "./Panel";

interface ShieldsPanelProps {
  shields: number;
}

/** Generate points for a regular hexagon centered at (cx, cy) with radius r. */
function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
  }
  return pts.join(" ");
}

/** Perimeter of a regular hexagon with given radius. */
function hexPerimeter(r: number): number {
  return 6 * r; // side = r for regular hexagon
}

export function ShieldsPanel({ shields }: ShieldsPanelProps) {
  const segments = 20;
  const filled = Math.round((shields / 100) * segments);

  const color =
    shields > 60
      ? "bg-phosphor"
      : shields > 25
        ? "bg-amber"
        : "bg-alert";

  const strokeColor =
    shields > 60
      ? "var(--color-phosphor)"
      : shields > 25
        ? "var(--color-amber)"
        : "var(--color-alert)";

  const glowColor =
    shields > 60
      ? "var(--color-phosphor-glow)"
      : shields > 25
        ? "var(--color-amber)"
        : "var(--color-alert)";

  const isCritical = shields <= 25;

  // Hex diagram calculations
  const cx = 60;
  const cy = 50;

  const outerR = 45;
  const middleR = 30;
  const innerR = 15;

  const outerPerim = hexPerimeter(outerR);
  const middlePerim = hexPerimeter(middleR);

  // Inner layer fills 0-50%, outer layer fills 50-100%
  const innerFill = useMemo(() => {
    const pct = Math.min(shields, 50) / 50; // 0-1
    const dashLen = middlePerim * pct;
    return {
      strokeDasharray: `${dashLen} ${middlePerim}`,
      strokeDashoffset: 0,
    };
  }, [shields, middlePerim]);

  const outerFill = useMemo(() => {
    const pct = Math.max(0, shields - 50) / 50; // 0-1
    const dashLen = outerPerim * pct;
    return {
      strokeDasharray: `${dashLen} ${outerPerim}`,
      strokeDashoffset: 0,
    };
  }, [shields, outerPerim]);

  return (
    <Panel label="Shields">
      <div className="flex flex-col items-center gap-3">
        <div className="text-2xl font-light glow-text">{shields}%</div>

        {/* Hexagonal shield diagram */}
        <svg
          viewBox="0 0 120 100"
          className="w-[120px] h-[100px]"
          style={isCritical ? { animation: "shieldCritical 1.5s infinite" } : undefined}
        >
          {/* Inner hex — ship core, always visible */}
          <polygon
            points={hexPoints(cx, cy, innerR)}
            fill="none"
            stroke="var(--color-phosphor-dim)"
            strokeWidth="1"
            opacity={0.5}
          />

          {/* Middle hex — background track */}
          <polygon
            points={hexPoints(cx, cy, middleR)}
            fill="none"
            stroke="var(--color-trim)"
            strokeWidth="2"
          />
          {/* Middle hex — fill */}
          <polygon
            points={hexPoints(cx, cy, middleR)}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            style={{
              ...innerFill,
              transition: "stroke-dasharray 0.5s ease-out, stroke 0.3s ease",
            }}
          />

          {/* Outer hex — background track */}
          <polygon
            points={hexPoints(cx, cy, outerR)}
            fill="none"
            stroke="var(--color-trim)"
            strokeWidth="2"
          />
          {/* Outer hex — fill */}
          <polygon
            points={hexPoints(cx, cy, outerR)}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            style={{
              ...outerFill,
              transition: "stroke-dasharray 0.5s ease-out, stroke 0.3s ease",
            }}
          />

          {/* Glow on filled portions */}
          {shields > 0 && (
            <>
              <polygon
                points={hexPoints(cx, cy, middleR)}
                fill="none"
                stroke={glowColor}
                strokeWidth="4"
                opacity={0.2}
                style={innerFill}
              />
              {shields > 50 && (
                <polygon
                  points={hexPoints(cx, cy, outerR)}
                  fill="none"
                  stroke={glowColor}
                  strokeWidth="4"
                  opacity={0.2}
                  style={outerFill}
                />
              )}
            </>
          )}

          {/* Ship icon — small dot at center */}
          <circle cx={cx} cy={cy} r="3" fill="var(--color-phosphor)" />
        </svg>

        {/* Segment bar (kept for quick readout) */}
        <div className="flex gap-[2px] w-full">
          {Array.from({ length: segments }).map((_, i) => (
            <div
              key={i}
              className={`h-2 flex-1 ${
                i < filled ? color : "bg-hull"
              } transition-all duration-300`}
            />
          ))}
        </div>
        <div className="text-[0.5rem] text-phosphor-dim uppercase tracking-widest">
          {shields > 60 ? "nominal" : shields > 25 ? "caution" : "critical"}
        </div>
      </div>
    </Panel>
  );
}
