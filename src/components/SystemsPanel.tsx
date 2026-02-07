"use client";

import { Panel } from "./Panel";
import type { SystemStatus } from "@/lib/runtime";

interface SystemsPanelProps {
  systems: ReadonlyArray<SystemStatus>;
  repairTarget: string | null;
  repairTimer: number;
  lifeSupportTimer: number;
}

function statusColor(status: SystemStatus["status"]) {
  switch (status) {
    case "nominal":
      return "text-phosphor";
    case "degraded":
      return "text-amber";
    case "offline":
      return "text-phosphor-dim";
  }
}

function indicatorClass(status: SystemStatus["status"]) {
  switch (status) {
    case "nominal":
      return "indicator";
    case "degraded":
      return "indicator--amber";
    case "offline":
      return "indicator--alert";
  }
}

function barColor(sys: SystemStatus): string {
  if (sys.status === "degraded") return "bg-amber-dim";
  if (sys.load >= 90) return "bg-amber";
  return "bg-phosphor-dim";
}

function barGlowStyle(sys: SystemStatus): React.CSSProperties | undefined {
  if (sys.status === "offline") return undefined;
  if (sys.load >= 90) {
    return { animation: "loadPulseFast 1s infinite" };
  }
  if (sys.load >= 70) {
    return { animation: "loadPulse 2s infinite" };
  }
  return undefined;
}

function rowStyle(
  sys: SystemStatus,
  repairTarget: string | null,
  lifeSupportTimer: number,
): React.CSSProperties | undefined {
  if (sys.name === repairTarget) {
    return { animation: "repairPulse 1.5s infinite" };
  }
  if (sys.name === "LIFE" && sys.status === "offline") {
    const speed = lifeSupportTimer >= 0 && lifeSupportTimer < 30 ? "0.3s" : "1s";
    return { animation: `lifeCritical ${speed} infinite` };
  }
  if (sys.status === "offline") {
    return { animation: "offlineFlicker 3s infinite" };
  }
  return undefined;
}

export function SystemsPanel({ systems, repairTarget, repairTimer, lifeSupportTimer }: SystemsPanelProps) {
  return (
    <Panel label="Systems">
      <div className="space-y-2 text-xs">
        {systems.map((sys) => (
          <div
            key={sys.name}
            className="flex items-center gap-3"
            style={rowStyle(sys, repairTarget, lifeSupportTimer)}
          >
            <span className={`indicator ${indicatorClass(sys.status)}`} />
            <span className={`w-12 ${statusColor(sys.status)}`}>
              {sys.name}
            </span>
            <div
              className="flex-1 h-1 bg-hull rounded overflow-hidden"
              style={barGlowStyle(sys)}
            >
              <div
                className={`h-full ${barColor(sys)} transition-all duration-500`}
                style={{ width: `${sys.load}%` }}
              />
            </div>
            <span className="text-phosphor-dim w-8 text-right">
              {sys.name === repairTarget
                ? "REP"
                : `${sys.load}%`}
            </span>
          </div>
        ))}
        {repairTarget && (
          <div className="text-[0.5rem] text-phosphor-dim uppercase tracking-widest mt-1">
            Repairing {repairTarget}... {Math.ceil(repairTimer)}s
          </div>
        )}
      </div>
    </Panel>
  );
}
