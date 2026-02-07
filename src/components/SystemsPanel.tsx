"use client";

import { Panel } from "./Panel";
import type { SystemStatus } from "@/lib/runtime";

interface SystemsPanelProps {
  systems: ReadonlyArray<SystemStatus>;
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

export function SystemsPanel({ systems }: SystemsPanelProps) {
  return (
    <Panel label="Systems">
      <div className="space-y-2 text-xs">
        {systems.map((sys) => (
          <div key={sys.name} className="flex items-center gap-3">
            <span className={`indicator ${indicatorClass(sys.status)}`} />
            <span className={`w-12 ${statusColor(sys.status)}`}>
              {sys.name}
            </span>
            <div className="flex-1 h-1 bg-hull rounded overflow-hidden">
              <div
                className="h-full bg-phosphor-dim transition-all duration-500"
                style={{ width: `${sys.load}%` }}
              />
            </div>
            <span className="text-phosphor-dim w-8 text-right">
              {sys.load}%
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
