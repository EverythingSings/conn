"use client";

import { Panel } from "./Panel";

interface ShieldsPanelProps {
  shields: number;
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

  return (
    <Panel label="Shields">
      <div className="flex flex-col items-center gap-3">
        <div className="text-2xl font-light glow-text">{shields}%</div>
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
