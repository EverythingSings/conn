"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Effect, ManagedRuntime } from "effect";
import {
  ShipService,
  ShipServiceLive,
  type ShipState,
  initialShipState,
} from "./runtime";

// Singleton managed runtime for client-side
const runtime = ManagedRuntime.make(ShipServiceLive);

/** Run an Effect that requires ShipService */
export function useEffectRunner() {
  const run = useCallback(
    <A>(effect: Effect.Effect<A, never, ShipService>): Promise<A> =>
      runtime.runPromise(effect),
    []
  );

  return run;
}

/** Subscribe to ship state via push notifications (no polling). */
export function useShipState(): ShipState {
  const [state, setState] = useState<ShipState>(initialShipState);
  const run = useEffectRunner();

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;

    const init = async () => {
      try {
        // Get initial state + subscribe to changes in one shot
        const result = await run(
          Effect.gen(function* () {
            const svc = yield* ShipService;
            const current = yield* svc.getState;
            return { current, subscribe: svc.subscribe };
          })
        );
        if (cancelled) return;
        setState(result.current);
        unsub = result.subscribe((s) => {
          if (!cancelled) setState(s);
        });
      } catch {
        // runtime not ready — retry once after a short delay
        if (!cancelled) {
          setTimeout(init, 200);
        }
      }
    };
    init();

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [run]);

  return state;
}

const SYNC_INTERVAL = 200; // ms

/** Poll the server for state updates and push into the Effect Ref. */
export function useServerSync() {
  const run = useEffectRunner();
  const activeRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (cancelled || activeRef.current) return;
      activeRef.current = true;
      try {
        const res = await fetch("/api/command");
        if (!res.ok) return;
        const json = (await res.json()) as { ok: boolean; state: ShipState };
        if (json.ok && !cancelled) {
          await run(
            Effect.gen(function* () {
              const svc = yield* ShipService;
              yield* svc.updateState(() => json.state);
            })
          );
        }
      } catch {
        // server unreachable — skip this tick
      } finally {
        activeRef.current = false;
      }
    };

    const id = setInterval(poll, SYNC_INTERVAL);
    poll(); // initial fetch immediately
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [run]);
}
