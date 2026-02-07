"use client";

import { useMemo } from "react";
import { useShipState, useServerSync } from "@/lib/hooks";
import { StatusBar } from "./StatusBar";
import { SystemsPanel } from "./SystemsPanel";
import { AlertsPanel } from "./AlertsPanel";
import { NavigationPanel } from "./NavigationPanel";
import { ShieldsPanel } from "./ShieldsPanel";
import { TrackerPanel } from "./TrackerPanel";
import { CommandInput } from "./CommandInput";
import { Starfield } from "./Starfield";
import { JumpFlash } from "./JumpFlash";
import { DestroyedOverlay } from "./DestroyedOverlay";

function powerFilter(power: "online" | "standby" | "offline"): React.CSSProperties {
  switch (power) {
    case "standby":
      return { filter: "brightness(0.5) saturate(0.5)", transition: "filter 1s ease" };
    case "offline":
      return { filter: "brightness(0.1) saturate(0)", transition: "filter 1s ease" };
    default:
      return { filter: "none", transition: "filter 1s ease" };
  }
}

function coherenceAttr(coherence: number): string | undefined {
  if (coherence < 30) return "critical";
  if (coherence < 50) return "low";
  return undefined;
}

export function Cockpit() {
  const state = useShipState();
  useServerSync();

  const filterStyle = useMemo(() => powerFilter(state.power), [state.power]);
  const cohAttr = coherenceAttr(state.coherence);

  return (
    <div className="flex flex-col h-screen">
      <Starfield
        velocity={state.velocity}
        heading={state.heading}
        power={state.power}
        coherence={state.coherence}
      />
      <JumpFlash latestAlert={state.alerts[0]} />
      <DestroyedOverlay destroyed={state.destroyed} />

      <StatusBar state={state} />

      <main
        className="flex-1 overflow-auto p-3"
        style={filterStyle}
        {...(cohAttr ? { "data-coherence": cohAttr } : {})}
      >
        <div className="grid grid-cols-3 gap-3 h-full">
          <NavigationPanel
            heading={state.heading}
            velocity={state.velocity}
            position={state.position}
            navTarget={state.navTarget}
            signal={state.signal}
            coherence={state.coherence}
          />
          <ShieldsPanel shields={state.shields} />
          <SystemsPanel
            systems={state.systems}
            repairTarget={state.repairTarget}
            repairTimer={state.repairTimer}
            lifeSupportTimer={state.lifeSupportTimer}
          />
          <AlertsPanel alerts={state.alerts} />
          <TrackerPanel
            position={state.position}
            heading={state.heading}
            velocity={state.velocity}
            scanning={state.scanning}
            scanProgress={state.scanProgress}
            scanResults={state.scanResults}
            systems={state.systems}
            pursuitEntities={state.pursuitEntities}
            encounters={state.encounters}
            phantomBlips={state.phantomBlips}
          />
        </div>
      </main>

      <CommandInput />
    </div>
  );
}
