"use client";

import { useRef, useEffect, useMemo } from "react";
import { Panel } from "./Panel";
import type { ShipState, NavTarget, SignalState } from "@/lib/runtime";

interface NavigationPanelProps {
  heading: ShipState["heading"];
  velocity: number;
  position: ShipState["position"];
  navTarget: NavTarget | null;
  signal: SignalState;
  coherence: number;
}

/** Shortest-path rotation that avoids jumps at 359→1° boundary. */
function useSmoothRotation(targetDeg: number): number {
  const cumulativeRef = useRef(targetDeg);
  const prevTargetRef = useRef(targetDeg);

  useEffect(() => {
    let delta = targetDeg - prevTargetRef.current;
    // Normalize delta to [-180, 180]
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    cumulativeRef.current += delta;
    prevTargetRef.current = targetDeg;
  }, [targetDeg]);

  return cumulativeRef.current;
}

export function NavigationPanel({ heading, velocity, position, navTarget, signal, coherence }: NavigationPanelProps) {
  const smoothAz = useSmoothRotation(heading.azimuth);

  // Coherence needle drift
  const needleDrift = coherence < 40
    ? ((Math.floor(Date.now() / 500) * 17 + Math.floor(position.x)) % 7) - 3
    : 0;

  // Velocity tier for engine bars
  const absVel = Math.abs(velocity);
  const velPct = Math.min(absVel / 50, 1);
  const engineColor =
    absVel >= 36
      ? "var(--color-amber)"
      : absVel >= 16
        ? "var(--color-phosphor)"
        : "var(--color-phosphor-dim)";

  // Nav target bearing
  const navBearing = useMemo(() => {
    if (!navTarget) return null;
    const dx = navTarget.destination.x - position.x;
    const dz = navTarget.destination.z - position.z;
    const angle = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
    const dist = Math.sqrt(dx * dx + (navTarget.destination.y - position.y) ** 2 + dz * dz);
    return { angle, dist };
  }, [navTarget, position]);

  // Signal waypoint bearing
  const signalBearing = useMemo(() => {
    if (!signal.active || !signal.targetPosition) return null;
    const dx = signal.targetPosition.x - position.x;
    const dz = signal.targetPosition.z - position.z;
    const angle = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
    const dist = Math.sqrt(dx * dx + (signal.targetPosition.y - position.y) ** 2 + dz * dz);
    return { angle, dist };
  }, [signal, position]);

  return (
    <Panel label="Navigation">
      <div className="flex flex-col items-center gap-3">
        {/* Minimal compass */}
        <div className="relative w-24 h-24 border border-trim rounded-full flex items-center justify-center">
          {/* Cardinal labels */}
          <span className="absolute -top-3 text-[0.5rem] text-phosphor-dim">
            N
          </span>
          <span className="absolute -bottom-3 text-[0.5rem] text-phosphor-dim">
            S
          </span>
          <span className="absolute -left-3 text-[0.5rem] text-phosphor-dim">
            W
          </span>
          <span className="absolute -right-3 text-[0.5rem] text-phosphor-dim">
            E
          </span>

          {/* Nav target chevron on compass ring */}
          {navBearing && (
            <div
              className="absolute w-0 h-0"
              style={{
                top: "50%",
                left: "50%",
                transform: `rotate(${navBearing.angle}deg) translateY(-44px)`,
                transformOrigin: "0 0",
                borderLeft: "4px solid transparent",
                borderRight: "4px solid transparent",
                borderBottom: "6px solid var(--color-cyan)",
                animation: "pulse 2s infinite",
                marginLeft: "-4px",
              }}
            />
          )}

          {/* Signal waypoint chevron (alert-red, distinct from nav) */}
          {signalBearing && (
            <div
              className="absolute w-0 h-0"
              style={{
                top: "50%",
                left: "50%",
                transform: `rotate(${signalBearing.angle}deg) translateY(-44px)`,
                transformOrigin: "0 0",
                borderLeft: "4px solid transparent",
                borderRight: "4px solid transparent",
                borderBottom: "6px solid var(--color-alert)",
                animation: "pulse 1.5s infinite",
                marginLeft: "-4px",
              }}
            />
          )}

          {/* Heading indicator line */}
          <div
            className="absolute w-[1px] h-10 bg-phosphor origin-bottom glow-text"
            style={{
              bottom: "50%",
              left: "50%",
              transform: `translateX(-50%) rotate(${smoothAz + needleDrift}deg)`,
              transformOrigin: "bottom center",
              transition: "transform 0.3s ease-out",
            }}
          />
          <div className="w-1.5 h-1.5 rounded-full bg-phosphor" />
        </div>

        <div className="text-xs space-y-1 text-center">
          <div>
            <span className="text-phosphor-dim">AZ </span>
            <span className="glow-text">
              {String(heading.azimuth).padStart(3, "0")}&deg;
            </span>
          </div>
          <div>
            <span className="text-phosphor-dim">EL </span>
            <span className="glow-text">
              {heading.elevation >= 0 ? "+" : ""}
              {heading.elevation}&deg;
            </span>
          </div>
          <div>
            <span className="text-phosphor-dim">VEL </span>
            <span className="glow-text">{velocity.toFixed(1)}</span>
          </div>

          {/* Nav target readout */}
          {navBearing && (
            <div className="text-cyan text-[0.5rem]">
              <span className="text-cyan-dim">NAV </span>
              <span style={{ animation: "pulse 1.5s infinite" }}>
                {">>> "}
              </span>
              {navBearing.dist.toFixed(1)}u
            </div>
          )}

          {/* Signal waypoint readout */}
          {signalBearing && (
            <div className="text-alert text-[0.5rem]">
              <span className="text-alert-dim">SIG </span>
              <span style={{ animation: "pulse 1s infinite" }}>
                {">>>>> "}
              </span>
              {signalBearing.dist.toFixed(1)}u
            </div>
          )}

          {/* Engine glow bars */}
          <div className="pt-1">
            <svg viewBox="0 0 120 16" className="w-full h-4">
              {/* Left thruster track */}
              <rect x="4" y="2" width="52" height="5" rx="1" fill="var(--color-hull)" stroke="var(--color-trim)" strokeWidth="0.5" />
              {/* Left thruster fill */}
              <rect
                x="4"
                y="2"
                width={52 * velPct}
                height="5"
                rx="1"
                fill={engineColor}
                opacity={velPct > 0 ? 0.8 : 0}
                style={absVel >= 36 ? { animation: "engineFlicker 0.5s infinite" } : undefined}
              />

              {/* Right thruster track */}
              <rect x="64" y="2" width="52" height="5" rx="1" fill="var(--color-hull)" stroke="var(--color-trim)" strokeWidth="0.5" />
              {/* Right thruster fill */}
              <rect
                x="64"
                y="2"
                width={52 * velPct}
                height="5"
                rx="1"
                fill={engineColor}
                opacity={velPct > 0 ? 0.8 : 0}
                style={absVel >= 36 ? { animation: "engineFlicker 0.5s infinite" } : undefined}
              />

              {/* Labels */}
              <text x="30" y="14" textAnchor="middle" fontSize="4" fill="var(--color-phosphor-dim)">PORT</text>
              <text x="90" y="14" textAnchor="middle" fontSize="4" fill="var(--color-phosphor-dim)">STBD</text>
            </svg>
          </div>

          <div className="border-t border-trim pt-1 mt-1 text-[0.5rem] space-y-0.5">
            <div>
              <span className="text-phosphor-dim">X </span>
              <span className="glow-text">{position.x.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-phosphor-dim">Y </span>
              <span className="glow-text">{position.y.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-phosphor-dim">Z </span>
              <span className="glow-text">{position.z.toFixed(1)}</span>
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}
