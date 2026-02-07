"use client";

import { Panel } from "./Panel";
import type { Alert } from "@/lib/runtime";

interface AlertsPanelProps {
  alerts: ReadonlyArray<Alert>;
}

function severityPrefix(severity: Alert["severity"]) {
  switch (severity) {
    case "info":
      return { text: "INF", className: "text-phosphor-dim" };
    case "warn":
      return { text: "WRN", className: "text-amber" };
    case "critical":
      return { text: "CRT", className: "text-alert" };
  }
}

export function AlertsPanel({ alerts }: AlertsPanelProps) {
  return (
    <Panel label="Log" cols={2}>
      <div className="space-y-1 text-xs font-light max-h-40 overflow-y-auto" data-testid="alerts-container">
        {alerts.map((alert) => {
          const prefix = severityPrefix(alert.severity);
          const time = new Date(alert.timestamp).toISOString().slice(11, 19);
          return (
            <div key={alert.id} className="flex gap-2 text-phosphor-dim">
              <span className="shrink-0">{time}</span>
              <span className={`shrink-0 ${prefix.className}`}>
                [{prefix.text}]
              </span>
              <span data-testid="alert-message">{alert.message}</span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
