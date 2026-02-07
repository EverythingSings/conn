"use client";

import { useShipState, useServerSync } from "@/lib/hooks";
import { StatusBar } from "./StatusBar";
import { SystemsPanel } from "./SystemsPanel";
import { AlertsPanel } from "./AlertsPanel";
import { NavigationPanel } from "./NavigationPanel";
import { ShieldsPanel } from "./ShieldsPanel";
import { TrackerPanel } from "./TrackerPanel";
import { CommandInput } from "./CommandInput";

export function Cockpit() {
  const state = useShipState();
  useServerSync();

  return (
    <div className="flex flex-col h-screen">
      <StatusBar state={state} />

      <main className="flex-1 overflow-auto p-3">
        <div className="grid grid-cols-3 gap-3 h-full">
          <NavigationPanel
            heading={state.heading}
            velocity={state.velocity}
            position={state.position}
          />
          <ShieldsPanel shields={state.shields} />
          <SystemsPanel systems={state.systems} />
          <AlertsPanel alerts={state.alerts} />
          <TrackerPanel
            position={state.position}
            heading={state.heading}
            velocity={state.velocity}
          />
        </div>
      </main>

      <CommandInput />
    </div>
  );
}
