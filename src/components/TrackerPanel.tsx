"use client";

import { useRef, useMemo } from "react";
import { Panel } from "./Panel";
import type { ShipState, Anomaly, SystemStatus, PursuitEntity, Encounter } from "@/lib/runtime";
import { scanRadius } from "@/lib/runtime";

interface TrackerPanelProps {
  position: ShipState["position"];
  heading: ShipState["heading"];
  velocity: number;
  scanning: boolean;
  scanProgress: number;
  scanResults: ReadonlyArray<Anomaly>;
  systems: ReadonlyArray<SystemStatus>;
  pursuitEntities: ReadonlyArray<PursuitEntity>;
  encounters: ReadonlyArray<Encounter>;
  phantomBlips: ReadonlyArray<Anomaly>;
}

function formatCoord(n: number): string {
  const sign = n >= 0 ? "+" : "-";
  const abs = Math.abs(n);
  const whole = Math.floor(abs).toString().padStart(5, "0");
  const frac = (abs % 1).toFixed(1).slice(2);
  return `${sign}${whole}.${frac}`;
}

const GRID_SIZE = 20;

function anomalyColor(type: Anomaly["type"]): string {
  switch (type) {
    case "energy-signature":
      return "var(--color-phosphor)";
    case "debris-field":
      return "var(--color-amber)";
    case "distress-signal":
      return "var(--color-alert)";
    case "gravitational-anomaly":
      return "var(--color-cyan)";
    case "subspace-rift":
      return "var(--color-amber)";
    case "unknown-contact":
      return "var(--color-phosphor-dim)";
  }
}

function anomalyPulseDur(type: Anomaly["type"]): string {
  switch (type) {
    case "distress-signal":
      return "0.6s";
    case "subspace-rift":
      return "0.4s";
    case "unknown-contact":
      return "2s";
    default:
      return "1.5s";
  }
}

export function TrackerPanel({
  position,
  heading,
  velocity,
  scanning,
  scanProgress,
  scanResults,
  systems,
  pursuitEntities,
  encounters,
  phantomBlips,
}: TrackerPanelProps) {
  const offsetX = -(position.x % GRID_SIZE);
  const offsetZ = -(position.z % GRID_SIZE);

  // Heading line direction (azimuth only for top-down XZ)
  const az = (heading.azimuth * Math.PI) / 180;
  const lineLen = 44;
  const lineX = Math.sin(az) * lineLen;
  const lineZ = -Math.cos(az) * lineLen; // SVG Y is inverted

  const range = Math.sqrt(
    position.x ** 2 + position.y ** 2 + position.z ** 2,
  );

  // Scan sweep angle — driven by scanProgress
  const sweepAngle = (scanProgress / 100) * 360;

  // Radar scale: map scan radius to 55px radar radius
  const radius = scanRadius(systems);
  const radarRadius = 55;

  // Combine real + phantom blips
  const allBlips = useMemo(() => {
    return [...scanResults, ...phantomBlips];
  }, [scanResults, phantomBlips]);

  // Compute blip positions relative to ship, rotated by heading
  const blips = useMemo(() => {
    if (allBlips.length === 0) return [];

    const scale = radius > 0 ? radarRadius / radius : 1;

    return allBlips.map((anomaly) => {
      const relX = anomaly.position.x - position.x;
      const relZ = anomaly.position.z - position.z;

      // Rotate so heading faces up on radar
      const cosAz = Math.cos(-az);
      const sinAz = Math.sin(-az);
      const rotX = relX * cosAz - relZ * sinAz;
      const rotZ = relX * sinAz + relZ * cosAz;

      const sx = 60 + rotX * scale;
      const sy = 60 - rotZ * scale; // SVG Y inverted

      // Angle for reveal mechanic
      const blipAngle = ((Math.atan2(relX, -relZ) * 180) / Math.PI + 360) % 360;

      const isPhantom = anomaly.id.startsWith("phantom-");

      return { anomaly, sx, sy, blipAngle, isPhantom };
    });
  }, [allBlips, position.x, position.z, az, radius]);

  // Compute pursuit entity positions on radar
  const pursuitBlips = useMemo(() => {
    if (pursuitEntities.length === 0) return [];

    const scale = radius > 0 ? radarRadius / radius : 1;

    return pursuitEntities.map((pe) => {
      const relX = pe.position.x - position.x;
      const relZ = pe.position.z - position.z;

      const cosAz = Math.cos(-az);
      const sinAz = Math.sin(-az);
      const rotX = relX * cosAz - relZ * sinAz;
      const rotZ = relX * sinAz + relZ * cosAz;

      return {
        pe,
        sx: 60 + rotX * scale,
        sy: 60 - rotZ * scale,
      };
    });
  }, [pursuitEntities, position.x, position.z, az, radius]);

  // Active encounter anomaly IDs for larger ring rendering
  const activeEncounterIds = useMemo(() => {
    return new Set(
      encounters.filter((e) => e.status === "active").map((e) => e.anomalyId),
    );
  }, [encounters]);

  // Sweep wedge SVG path (15° arc)
  const sweepPath = useMemo(() => {
    if (!scanning) return "";
    const cx = 60;
    const cy = 60;
    const r = 55;
    const startAngle = ((sweepAngle - 15) * Math.PI) / 180 - Math.PI / 2;
    const endAngle = (sweepAngle * Math.PI) / 180 - Math.PI / 2;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
  }, [scanning, sweepAngle]);

  // Track sweep for reveal mechanic — a ref to track max swept angle
  const maxSweptRef = useRef(0);
  if (scanning) {
    maxSweptRef.current = sweepAngle;
  } else if (scanProgress === 0) {
    maxSweptRef.current = 0;
  }

  // If scan is complete (not scanning but has results), reveal all
  const scanComplete = !scanning && scanResults.length > 0;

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

            {/* Scan sweep wedge */}
            {scanning && sweepPath && (
              <path
                d={sweepPath}
                fill="var(--color-phosphor)"
                opacity={0.15}
                style={{ transition: "opacity 300ms ease" }}
              />
            )}

            {/* Heading line */}
            <line
              x1="60"
              y1="60"
              x2={60 + lineX}
              y2={60 + lineZ}
              stroke="var(--color-phosphor-dim)"
              strokeWidth="1"
            />

            {/* Anomaly blips */}
            {blips.map(({ anomaly, sx, sy, blipAngle, isPhantom }) => {
              // Clip to radar bounds
              if (sx < 2 || sx > 118 || sy < 2 || sy > 118) return null;

              // Reveal mechanic: only show after sweep has passed during scan (non-phantoms)
              if (!isPhantom && scanning && blipAngle > maxSweptRef.current) return null;

              // If not scanning and no results, don't show (non-phantoms)
              if (!isPhantom && !scanComplete && !scanning) return null;

              const color = anomalyColor(anomaly.type);
              const pulseDur = isPhantom ? "2.5s" : anomalyPulseDur(anomaly.type);
              const baseOpacity = isPhantom ? 0.4 : 1;
              const hasActiveEncounter = activeEncounterIds.has(anomaly.id);

              return (
                <g key={anomaly.id}>
                  {/* Inner dot */}
                  <circle cx={sx} cy={sy} r="2" fill={color} opacity={baseOpacity}>
                    <animate
                      attributeName="opacity"
                      values={isPhantom ? "0.4;0.1;0.4" : "1;0.4;1"}
                      dur={pulseDur}
                      repeatCount="indefinite"
                    />
                  </circle>
                  {/* Outer expanding ring */}
                  <circle
                    cx={sx}
                    cy={sy}
                    r="4"
                    fill="none"
                    stroke={color}
                    strokeWidth="0.5"
                    opacity={baseOpacity}
                  >
                    <animate
                      attributeName="r"
                      values="2;5"
                      dur={pulseDur}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values={isPhantom ? "0.3;0" : "0.8;0"}
                      dur={pulseDur}
                      repeatCount="indefinite"
                    />
                  </circle>
                  {/* Active encounter ring */}
                  {hasActiveEncounter && (
                    <circle
                      cx={sx}
                      cy={sy}
                      r="6"
                      fill="none"
                      stroke={color}
                      strokeWidth="0.5"
                    >
                      <animate
                        attributeName="r"
                        values="6;12"
                        dur="2s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.8;0"
                        dur="2s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                </g>
              );
            })}

            {/* Pursuit entity blips (alert-red, fast pulse, directional arrow) */}
            {pursuitBlips.map(({ pe, sx, sy }) => {
              if (sx < 2 || sx > 118 || sy < 2 || sy > 118) return null;

              // Direction arrow from pursuit to ship center
              const dx = 60 - sx;
              const dy = 60 - sy;
              const len = Math.sqrt(dx * dx + dy * dy);
              const arrowLen = 6;
              const ax = len > 0 ? (dx / len) * arrowLen : 0;
              const ay = len > 0 ? (dy / len) * arrowLen : 0;

              return (
                <g key={pe.id}>
                  <circle cx={sx} cy={sy} r="3" fill="var(--color-alert)">
                    <animate
                      attributeName="r"
                      values="3;5;3"
                      dur="0.6s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="1;0.5;1"
                      dur="0.6s"
                      repeatCount="indefinite"
                    />
                  </circle>
                  {/* Direction arrow */}
                  <line
                    x1={sx}
                    y1={sy}
                    x2={sx + ax}
                    y2={sy + ay}
                    stroke="var(--color-alert)"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}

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
          {scanning && (
            <span className="text-phosphor ml-2">SCAN {Math.round(scanProgress)}%</span>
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
