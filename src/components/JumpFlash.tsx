"use client";

import { useEffect, useState, useRef } from "react";
import type { Alert } from "@/lib/runtime";

interface JumpFlashProps {
  latestAlert: Alert | undefined;
}

export function JumpFlash({ latestAlert }: JumpFlashProps) {
  const [flashing, setFlashing] = useState(false);
  const lastAlertIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!latestAlert) return;
    if (latestAlert.id === lastAlertIdRef.current) return;

    lastAlertIdRef.current = latestAlert.id;

    if (latestAlert.message.startsWith("Jump complete")) {
      setFlashing(true);
      const timer = setTimeout(() => setFlashing(false), 600);
      return () => clearTimeout(timer);
    }
  }, [latestAlert]);

  if (!flashing) return null;

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none"
      style={{ animation: "jumpFlash 600ms ease-out forwards" }}
      aria-hidden="true"
    />
  );
}
