"use client";

interface DestroyedOverlayProps {
  destroyed: boolean;
}

export function DestroyedOverlay({ destroyed }: DestroyedOverlayProps) {
  if (!destroyed) return null;

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center"
      style={{ animation: "destroyedFlicker 3s infinite" }}
      aria-hidden="true"
    >
      <div className="text-center">
        <div className="text-alert text-2xl font-bold tracking-[0.3em] glow-text">
          SHIP DESTROYED
        </div>
        <div className="text-alert-dim text-xs mt-4 tracking-[0.2em] uppercase">
          type &apos;restart&apos; to reinitialize
        </div>
      </div>
    </div>
  );
}
