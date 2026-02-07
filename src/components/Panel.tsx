"use client";

import { type ReactNode } from "react";

interface PanelProps {
  label: string;
  children: ReactNode;
  className?: string;
  cols?: 1 | 2 | 3;
}

export function Panel({ label, children, className = "", cols = 1 }: PanelProps) {
  const colSpan =
    cols === 3 ? "col-span-3" : cols === 2 ? "col-span-2" : "col-span-1";

  return (
    <div className={`panel ${colSpan} ${className}`} data-testid={`panel-${label.toLowerCase().replace(/\s+/g, "-")}`}>
      <div className="panel-header">{label}</div>
      {children}
    </div>
  );
}
