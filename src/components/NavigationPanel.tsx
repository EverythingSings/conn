"use client";

import { Panel } from "./Panel";
import type { ShipState } from "@/lib/runtime";

interface NavigationPanelProps {
  heading: ShipState["heading"];
  velocity: number;
  position: ShipState["position"];
}

export function NavigationPanel({ heading, velocity, position }: NavigationPanelProps) {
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

          {/* Heading indicator line */}
          <div
            className="absolute w-[1px] h-10 bg-phosphor origin-bottom glow-text"
            style={{
              bottom: "50%",
              left: "50%",
              transform: `translateX(-50%) rotate(${heading.azimuth}deg)`,
              transformOrigin: "bottom center",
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
