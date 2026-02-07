import {
  type ShipState,
  type Alert,
  withPropLoad,
} from "./runtime";

export interface CommandResult {
  readonly state: ShipState;
  readonly newAlerts: Alert[];
}

function makeAlert(severity: Alert["severity"], message: string): Alert {
  return {
    id: crypto.randomUUID(),
    severity,
    message,
    timestamp: Date.now(),
  };
}

function addAlerts(state: ShipState, alerts: Alert[]): ShipState {
  return {
    ...state,
    alerts: [...alerts, ...state.alerts].slice(0, 50),
  };
}

export function executeCommand(state: ShipState, command: string): CommandResult {
  const trimmed = command.trim().toLowerCase();
  if (!trimmed) return { state, newAlerts: [] };

  const parts = trimmed.split(/\s+/);
  const verb = parts[0];

  switch (verb) {
    case "power": {
      if (parts[1] === undefined) {
        const a = makeAlert("info", `Power: ${state.power}`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const mode = parts[1];
      if (!["online", "standby", "offline"].includes(mode)) {
        const a = makeAlert("warn", "Usage: power <online|standby|offline>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const next = { ...state, power: mode as "online" | "standby" | "offline" };
      const a = makeAlert("info", `Power set to ${mode}`);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "heading":
    case "hdg": {
      if (parts[1] === undefined) {
        const a = makeAlert(
          "info",
          `Heading: ${state.heading.azimuth}/${state.heading.elevation}`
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
        `Heading set to ${normAz}°/${el >= 0 ? "+" : ""}${el}°`
      );
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "vel":
    case "velocity": {
      if (parts[1] === undefined) {
        const a = makeAlert("info", `Velocity: ${state.velocity}`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const v = Number(parts[1]);
      if (isNaN(v)) {
        const a = makeAlert("warn", "Usage: vel <speed>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const next = {
        ...state,
        velocity: v,
        systems: withPropLoad(state.systems, v),
      };
      const a = makeAlert("info", `Velocity set to ${v} m/s`);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "shields":
    case "shd": {
      if (parts[1] === undefined) {
        const a = makeAlert("info", `Shields: ${state.shields}%`);
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const pct = Number(parts[1]);
      if (isNaN(pct) || pct < 0 || pct > 100) {
        const a = makeAlert("warn", "Usage: shields <0-100>");
        return { state: addAlerts(state, [a]), newAlerts: [a] };
      }
      const next = { ...state, shields: pct };
      const a = makeAlert("info", `Shields set to ${pct}%`);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "stop": {
      const next = {
        ...state,
        velocity: 0,
        systems: withPropLoad(state.systems, 0),
      };
      const a = makeAlert("info", "All stop");
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "all": {
      if (parts[1] === "stop") {
        const next = {
          ...state,
          velocity: 0,
          systems: withPropLoad(state.systems, 0),
        };
        const a = makeAlert("info", "All stop");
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
      const next = {
        ...state,
        position: { x, y, z },
        velocity: 0,
        systems: withPropLoad(state.systems, 0),
      };
      const a = makeAlert("info", `Jump complete — position ${x}/${y}/${z}`);
      return { state: addAlerts(next, [a]), newAlerts: [a] };
    }

    case "pos": {
      const a = makeAlert(
        "info",
        `Position: ${state.position.x.toFixed(1)} / ${state.position.y.toFixed(1)} / ${state.position.z.toFixed(1)}`
      );
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    case "status": {
      const a = makeAlert(
        "info",
        `Status: power=${state.power} heading=${state.heading.azimuth}/${state.heading.elevation} velocity=${state.velocity} shields=${state.shields} position=${state.position.x}/${state.position.y}/${state.position.z}`
      );
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    case "help": {
      const a = makeAlert(
        "info",
        "power [mode] | heading <az> [el] | vel <speed> | shields <0-100> | stop | jump <x y z> | pos | status | help"
      );
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }

    default: {
      const a = makeAlert("warn", `Unknown command: ${verb}`);
      return { state: addAlerts(state, [a]), newAlerts: [a] };
    }
  }
}
