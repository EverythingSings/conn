import {
  type ShipState,
  type Alert,
  NAV_MAX_SPEED,
  JUMP_COOLDOWN,
  JUMP_COHERENCE_COST,
  REPAIR_DURATION,
  initialShipState,
  withPropLoad,
  scanRadius,
} from "./runtime";
import { garbleText } from "./garble";
import { SIGNAL_CHAPTERS } from "./signal-data";

export interface CommandResult {
  readonly state: ShipState;
  readonly newAlerts: Alert[];
}

function makeAlert(severity: Alert["severity"], message: string, coherence?: number): Alert {
  const finalMessage =
    severity !== "info" || coherence === undefined
      ? message
      : garbleText(message, coherence);
  return {
    id: crypto.randomUUID(),
    severity,
    message: finalMessage,
    timestamp: Date.now(),
  };
}

function addAlerts(state: ShipState, alerts: Alert[]): ShipState {
  return {
    ...state,
    alerts: [...alerts, ...state.alerts].slice(0, 50),
  };
}

/** Check if coherence < 25 causes command garble (random failure). */
function shouldGarbleCommand(state: ShipState, command: string): boolean {
  if (state.coherence >= 25) return false;
  // Deterministic from coherence + command hash
  let hash = 0;
  for (let i = 0; i < command.length; i++) {
    hash = ((hash << 5) - hash + command.charCodeAt(i)) | 0;
  }
  const roll = Math.abs((hash + Math.floor(state.coherence * 7)) % 100);
  return roll < (25 - state.coherence);
}

/** Apply heading display drift when coherence < 40. Only for query display, not actual state. */
function driftedHeading(state: ShipState): { azimuth: number; elevation: number } {
  if (state.coherence >= 40) return state.heading;
  const drift = (40 - state.coherence) / 4;
  // Use position as a seed for deterministic drift
  const seed = Math.floor(state.position.x + state.position.z) % 100;
  const azDrift = (seed % (drift * 2 + 1)) - drift;
  const elDrift = ((seed * 3) % (drift * 2 + 1)) - drift;
  return {
    azimuth: ((state.heading.azimuth + azDrift) % 360 + 360) % 360,
    elevation: state.heading.elevation + elDrift,
  };
}

export function executeCommand(state: ShipState, command: string): CommandResult {
  const trimmed = command.trim().toLowerCase();
  if (!trimmed) return { state, newAlerts: [] };

  // --- Destroyed guard ---
  if (state.destroyed) {
    if (trimmed === "restart") {
      const next: ShipState = { ...initialShipState, alerts: [] };
      const a = makeAlert("info", "Ship reconstructed. All systems reset.");
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }
    if (trimmed === "status" || trimmed === "help") {
      // Allow through
    } else {
      const a = makeAlert("warn", "Ship destroyed. Use 'restart' to reinitialize.");
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }
  }

  // --- Command garble at very low coherence ---
  if (shouldGarbleCommand(state, trimmed)) {
    const a = makeAlert("warn", "Command garbled — try again");
    return { state: addAlerts(state, [a]), newAlerts: [a] };
  }

  const parts = trimmed.split(/\s+/);
  const verb = parts[0];

  switch (verb) {
    case "power": {
      if (parts[1] === undefined) {
        const a = makeAlert("info", `Power: ${state.power}`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const mode = parts[1];
      if (!["online", "standby", "offline"].includes(mode)) {
        const a = makeAlert("warn", "Usage: power <online|standby|offline>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const next = { ...state, power: mode as "online" | "standby" | "offline" };
      const a = makeAlert("info", `Power set to ${mode}`, state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "heading":
    case "hdg": {
      if (parts[1] === undefined) {
        const h = driftedHeading(state);
        const a = makeAlert(
          "info",
          `Heading: ${h.azimuth}/${h.elevation}`,
          state.coherence,
        );
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const az = Number(parts[1]);
      const el = parts[2] !== undefined ? Number(parts[2]) : 0;
      if (isNaN(az)) {
        const a = makeAlert("warn", "Usage: heading <azimuth> [elevation]");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const normAz = ((az % 360) + 360) % 360;
      const next = { ...state, heading: { azimuth: normAz, elevation: el } };
      const a = makeAlert(
        "info",
        `Heading set to ${normAz}°/${el >= 0 ? "+" : ""}${el}°`,
        state.coherence,
      );
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "vel":
    case "velocity": {
      if (parts[1] === undefined) {
        const a = makeAlert("info", `Velocity: ${state.velocity}`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const v = Number(parts[1]);
      if (isNaN(v) || v < 0 || v > NAV_MAX_SPEED) {
        const a = makeAlert("warn", "Usage: vel <0-50>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const next = {
        ...state,
        velocity: v,
        systems: withPropLoad(state.systems, v),
      };
      const a = makeAlert("info", `Velocity set to ${v} m/s`, state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "shields":
    case "shd": {
      if (parts[1] === undefined) {
        const a = makeAlert("info", `Shields: ${state.shields}%`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const pct = Number(parts[1]);
      if (isNaN(pct) || pct < 0 || pct > 100) {
        const a = makeAlert("warn", "Usage: shields <0-100>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const next = { ...state, shields: pct };
      const a = makeAlert("info", `Shields set to ${pct}%`, state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "stop": {
      const next = {
        ...state,
        velocity: 0,
        systems: withPropLoad(state.systems, 0),
      };
      const a = makeAlert("info", "All stop", state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "all": {
      if (parts[1] === "stop") {
        const next = {
          ...state,
          velocity: 0,
          systems: withPropLoad(state.systems, 0),
        };
        const a = makeAlert("info", "All stop", state.coherence);
        return { state: addAlerts(next, [a]), newAlerts: [a] };
      }
      const a = makeAlert("warn", `Unknown command: ${trimmed}`);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    case "jump":
    case "jmp": {
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const z = Number(parts[3]);
      if (isNaN(x) || isNaN(y) || isNaN(z)) {
        const a = makeAlert("warn", "Usage: jump <x> <y> <z>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      // PROP check
      const propSys = state.systems.find((s) => s.name === "PROP");
      if (propSys?.status === "offline") {
        const a = makeAlert("warn", "PROP offline — jump drive unavailable");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      // Jump cooldown check
      if (state.jumpCooldown > 0) {
        const remaining = Math.ceil(state.jumpCooldown);
        const a = makeAlert("info", `Jump drive charging — ${remaining}s remaining`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      const cooldownMult = propSys?.status === "degraded" ? 1.5 : 1;
      const next = {
        ...state,
        position: { x, y, z },
        velocity: 0,
        systems: withPropLoad(state.systems, 0),
        jumpCooldown: JUMP_COOLDOWN * cooldownMult,
        coherence: Math.max(0, state.coherence - JUMP_COHERENCE_COST),
      };
      const a = makeAlert("info", `Jump complete — position ${x}/${y}/${z}`, state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "pos": {
      const a = makeAlert(
        "info",
        `Position: ${state.position.x.toFixed(1)} / ${state.position.y.toFixed(1)} / ${state.position.z.toFixed(1)}`,
        state.coherence,
      );
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    case "status": {
      // Status is NEVER garbled — agents need reliable state dump
      let msg = `Status: power=${state.power} heading=${state.heading.azimuth}/${state.heading.elevation} velocity=${state.velocity} shields=${state.shields} hull=${state.hull} coherence=${state.coherence} position=${state.position.x}/${state.position.y}/${state.position.z}`;
      if (state.signal.active) {
        msg += ` signal=${state.signal.chapter}.${state.signal.waypoint}`;
      } else {
        msg += " signal=none";
      }
      if (state.jumpCooldown > 0) {
        msg += ` jumpcd=${Math.ceil(state.jumpCooldown)}`;
      }
      const a = makeAlert("info", msg);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    case "scan": {
      const scanSys = state.systems.find((s) => s.name === "SCAN");
      if (scanSys?.status === "offline") {
        const a = makeAlert("warn", "SCAN system offline");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      if (parts[1] === "results") {
        const results = state.scanResults;
        if (results.length === 0) {
          const a = makeAlert("info", "Scan: no contacts", state.coherence);
          return { state: addAlerts(state, [a]), newAlerts: [a] };
        }
        const shown = results.slice(0, 5);
        const lines = shown.map(
          (r) =>
            `${r.label} at ${r.position.x}/${r.position.y}/${r.position.z}`,
        );
        const suffix =
          results.length > 5 ? ` +${results.length - 5} more` : "";
        const a = makeAlert(
          "info",
          `Scan: ${results.length} contact(s) — ${lines.join("; ")}${suffix}`,
          state.coherence,
        );
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      if (parts[1] !== undefined) {
        const a = makeAlert("warn", "Usage: scan [results]");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      if (state.scanning) {
        const pct = Math.round(state.scanProgress);
        const a = makeAlert("info", `Scan: in progress ${pct}%`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      if (state.scanCooldown > 0) {
        const remaining = Math.ceil(state.scanCooldown);
        const a = makeAlert("info", `Scan: cooldown ${remaining}s remaining`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      const r = scanRadius(state.systems);
      const next: ShipState = {
        ...state,
        scanning: true,
        scanProgress: 0,
        scanResults: [],
      };

      // Scanning eldritch types at close range costs coherence
      const eldritchNearby = state.scanResults.filter((a) =>
        (a.type === "subspace-rift" || a.type === "unknown-contact") &&
        Math.sqrt(
          (a.position.x - state.position.x) ** 2 +
          (a.position.y - state.position.y) ** 2 +
          (a.position.z - state.position.z) ** 2,
        ) < 50,
      );
      let coherenceCost = 0;
      if (eldritchNearby.length > 0) {
        coherenceCost = 2 + Math.min(3, eldritchNearby.length);
      }

      const finalState = coherenceCost > 0
        ? { ...next, coherence: Math.max(0, state.coherence - coherenceCost) }
        : next;

      const alertMsg = coherenceCost > 0
        ? `Scan: initiated radius=${r}. Something looked back. Coherence -${coherenceCost}`
        : `Scan: initiated radius=${r}`;
      const a = makeAlert("info", alertMsg, state.coherence);
      return { state: addAlerts(finalState, [a]), newAlerts: [a] };
    }

    case "nav": {
      // Query: no args
      if (parts[1] === undefined) {
        const t = state.navTarget;
        const msg = t
          ? `Nav target: ${t.destination.x}/${t.destination.y}/${t.destination.z} at ${t.maxSpeed} m/s`
          : "Nav target: none";
        const a = makeAlert("info", msg, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      // Clear
      if (parts[1] === "clear") {
        const next: ShipState = {
          ...state,
          navTarget: null,
          velocity: 0,
          systems: withPropLoad(state.systems, 0),
        };
        const a = makeAlert("info", "Nav target cleared", state.coherence);
        return { state: addAlerts(next, [a]), newAlerts: [a] };
      }

      // Signal shorthand
      if (parts[1] === "signal" || parts[1] === "sig") {
        if (!state.signal.active || !state.signal.targetPosition) {
          const a = makeAlert("warn", "No active signal waypoint");
          return { state: addAlerts(state, [a]), newAlerts: [a] };
        }
        const tp = state.signal.targetPosition;
        const next: ShipState = {
          ...state,
          navTarget: { destination: { ...tp }, maxSpeed: NAV_MAX_SPEED },
        };
        const a = makeAlert("info", `Nav target set to ${tp.x}/${tp.y}/${tp.z} at ${NAV_MAX_SPEED} m/s`, state.coherence);
        return { state: addAlerts(next, [a]), newAlerts: [a] };
      }

      // Set: need x y z, optional speed
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const z = Number(parts[3]);
      if (isNaN(x) || isNaN(y) || isNaN(z)) {
        const a = makeAlert("warn", "Usage: nav <x> <y> <z> [speed] | nav clear | nav signal");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      let speed = NAV_MAX_SPEED;
      if (parts[4] !== undefined) {
        speed = Number(parts[4]);
        if (isNaN(speed)) {
          const a = makeAlert("warn", "Usage: nav <x> <y> <z> [speed] | nav clear | nav signal");
          return { state: addAlerts(state, [a]), newAlerts: [a] };
        }
      }
      speed = Math.max(1, Math.min(NAV_MAX_SPEED, speed));

      // Check PROP system
      const propSys = state.systems.find((s) => s.name === "PROP");
      if (propSys?.status === "offline") {
        const a = makeAlert("warn", "PROP system offline — navigation unavailable");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      const next: ShipState = {
        ...state,
        navTarget: { destination: { x, y, z }, maxSpeed: speed },
      };
      const a = makeAlert("info", `Nav target set to ${x}/${y}/${z} at ${speed} m/s`, state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    // --- Phase 1: Hull ---
    case "hull": {
      const a = makeAlert("info", `Hull: ${state.hull}%`, state.coherence);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    // --- Phase 1: Coherence ---
    case "coherence":
    case "coh": {
      const a = makeAlert("info", `Coherence: ${Math.round(state.coherence)}%`, state.coherence);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    // --- Phase 1: Restart ---
    case "restart": {
      if (!state.destroyed) {
        const a = makeAlert("warn", "Ship operational — restart unavailable");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      // Handled above in destroyed guard
      const next: ShipState = { ...initialShipState, alerts: [] };
      const a = makeAlert("info", "Ship reconstructed. All systems reset.");
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    // --- Phase 2: Encounters query ---
    case "encounters":
    case "enc": {
      const active = state.encounters.filter((e) => e.status !== "resolved");
      if (active.length === 0) {
        const a = makeAlert("info", "Encounters: none", state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const lines = active.map((e) => {
        const dist = Math.round(
          Math.sqrt(
            (e.position.x - state.position.x) ** 2 +
            (e.position.y - state.position.y) ** 2 +
            (e.position.z - state.position.z) ** 2,
          ),
        );
        return `${e.type} at ${dist}u`;
      });
      const a = makeAlert(
        "info",
        `Encounters: ${active.length} active — ${lines.join("; ")}`,
        state.coherence,
      );
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    // --- Phase 2: Hail ---
    case "hail": {
      const distressEnc = state.encounters.find(
        (e) => e.data.kind === "distress" && e.status === "active" && e.data.outcome === "pending",
      );
      if (!distressEnc) {
        const a = makeAlert("warn", "No active distress signal to hail");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      // Deterministic outcome: 60% safe, 40% trap
      let hash = 0;
      for (let i = 0; i < distressEnc.anomalyId.length; i++) {
        hash = ((hash << 5) - hash + distressEnc.anomalyId.charCodeAt(i)) | 0;
      }
      const roll = Math.abs(hash % 100);
      const isTrap = roll < 40;

      if (isTrap) {
        const next: ShipState = {
          ...state,
          coherence: Math.max(0, state.coherence - 10),
          encounters: state.encounters.map((e) =>
            e.id === distressEnc.id
              ? { ...e, status: "resolved" as const, data: { ...e.data, hailed: true, outcome: "failure" as const } }
              : e,
          ),
        };
        const a = makeAlert("critical", "Hail response — it was a trap. Coherence -10", state.coherence);
        return { state: addAlerts(next, [a]), newAlerts: [a] };
      } else {
        const next: ShipState = {
          ...state,
          encounters: state.encounters.map((e) =>
            e.id === distressEnc.id
              ? { ...e, status: "resolved" as const, data: { ...e.data, hailed: true, outcome: "success" as const } }
              : e,
          ),
        };
        const a = makeAlert("info", "Hail acknowledged — survivors recovered. Signal cleared.", state.coherence);
        return { state: addAlerts(next, [a]), newAlerts: [a] };
      }
    }

    // --- Phase 3: Signal ---
    case "signal":
    case "sig": {
      if (parts[1] === "listen") {
        if (state.signal.active) {
          const a = makeAlert("info", "Signal already active", state.coherence);
          return { state: addAlerts(state, [a]), newAlerts: [a] };
        }
        const chapter = SIGNAL_CHAPTERS[0];
        const wp = chapter.waypoints[0];
        const next: ShipState = {
          ...state,
          signal: {
            active: true,
            chapter: 1,
            waypoint: 0,
            totalWaypoints: chapter.waypoints.length,
            targetPosition: { ...wp.position },
            arrived: false,
            fragments: [],
          },
        };
        const a = makeAlert(
          "info",
          `Signal locked. Coordinates received: ${wp.position.x}/${wp.position.y}/${wp.position.z}. Something is waiting.`,
          state.coherence,
        );
        return { state: addAlerts(next, [a]), newAlerts: [a] };
      }

      if (parts[1] === "log") {
        if (state.signal.fragments.length === 0) {
          const a = makeAlert("info", "Signal log: empty", state.coherence);
          return { state: addAlerts(state, [a]), newAlerts: [a] };
        }
        const logText = state.signal.fragments
          .map((f, i) => `[${i + 1}] ${f}`)
          .join(" | ");
        const a = makeAlert("info", `Signal log: ${logText}`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      if (parts[1] !== undefined) {
        const a = makeAlert("warn", "Usage: signal [listen|log]");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      // Query
      if (!state.signal.active) {
        const a = makeAlert("info", "Signal: not tracking", state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const tp = state.signal.targetPosition;
      if (tp) {
        const dist = Math.sqrt(
          (tp.x - state.position.x) ** 2 +
          (tp.y - state.position.y) ** 2 +
          (tp.z - state.position.z) ** 2,
        );
        const a = makeAlert(
          "info",
          `Signal: Ch.${state.signal.chapter} W.${state.signal.waypoint + 1}/${state.signal.totalWaypoints} — target ${tp.x}/${tp.y}/${tp.z} at ${Math.round(dist)}u`,
          state.coherence,
        );
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const a = makeAlert("info", "Signal: tracking complete", state.coherence);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    // --- Phase 4: Repair ---
    case "repair":
    case "rep": {
      if (parts[1] === undefined) {
        // Query damaged systems
        const damaged = state.systems.filter((s) => s.status !== "nominal");
        if (damaged.length === 0) {
          const a = makeAlert("info", "All systems nominal", state.coherence);
          return { state: addAlerts(state, [a]), newAlerts: [a] };
        }
        const lines = damaged.map((s) => `${s.name}(${s.status})`);
        const a = makeAlert("info", `Damaged systems: ${lines.join(" ")}`, state.coherence);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      const sysName = parts[1].toUpperCase();
      const sys = state.systems.find((s) => s.name === sysName);
      if (!sys) {
        const a = makeAlert("warn", `Unknown system: ${sysName}`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      if (sys.status === "nominal") {
        const a = makeAlert("warn", `${sysName} is already nominal`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      // Check for hostile encounters within 50u
      const hasHostileNearby = state.pursuitEntities.some((pe) => {
        const dist = Math.sqrt(
          (pe.position.x - state.position.x) ** 2 +
          (pe.position.y - state.position.y) ** 2 +
          (pe.position.z - state.position.z) ** 2,
        );
        return dist < 50;
      });
      if (hasHostileNearby) {
        const a = makeAlert("warn", "Cannot repair — hostile contact within 50u");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      if (state.repairTarget !== null) {
        const a = makeAlert("warn", `Already repairing ${state.repairTarget}`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }

      const next: ShipState = {
        ...state,
        repairTarget: sysName,
        repairTimer: REPAIR_DURATION,
      };
      const a = makeAlert("info", `Repairing ${sysName}...`, state.coherence);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "help": {
      const a = makeAlert(
        "info",
        "power [mode] | heading <az> [el] | vel <0-50> | shields <0-100> | stop | jump <x y z> | nav <x y z> [speed] | nav clear | nav signal | pos | scan [results] | status | hull | coherence | restart | encounters | hail | signal [listen|log] | repair [system] | help",
      );
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    default: {
      const a = makeAlert("warn", `Unknown command: ${verb}`);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }
  }
}
