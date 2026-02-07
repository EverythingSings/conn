import { Effect, Layer, Context, Ref, Stream } from "effect";

// --- Ship State ---

export interface Anomaly {
  readonly id: string;
  readonly type:
    | "energy-signature"
    | "debris-field"
    | "distress-signal"
    | "gravitational-anomaly"
    | "subspace-rift"
    | "unknown-contact";
  readonly label: string;
  readonly position: { x: number; y: number; z: number };
}

export interface NavTarget {
  readonly destination: { x: number; y: number; z: number };
  readonly maxSpeed: number;
}

export interface ShipState {
  readonly power: "online" | "standby" | "offline";
  readonly shields: number; // 0-100
  readonly heading: { azimuth: number; elevation: number };
  readonly velocity: number;
  readonly position: { x: number; y: number; z: number };
  readonly alerts: ReadonlyArray<Alert>;
  readonly systems: ReadonlyArray<SystemStatus>;
  readonly navTarget: NavTarget | null;
  readonly scanning: boolean;
  readonly scanProgress: number; // 0-100
  readonly scanCooldown: number; // seconds remaining
  readonly scanResults: ReadonlyArray<Anomaly>;
}

export interface Alert {
  readonly id: string;
  readonly severity: "info" | "warn" | "critical";
  readonly message: string;
  readonly timestamp: number;
}

export interface SystemStatus {
  readonly name: string;
  readonly status: "nominal" | "degraded" | "offline";
  readonly load: number; // 0-100
}

export const initialShipState: ShipState = {
  power: "online",
  shields: 100,
  heading: { azimuth: 0, elevation: 0 },
  velocity: 0,
  position: { x: 0, y: 0, z: 0 },
  alerts: [
    {
      id: "boot-0",
      severity: "info",
      message: "All systems nominal",
      timestamp: 0,
    },
  ],
  systems: [
    { name: "NAV", status: "nominal", load: 12 },
    { name: "COMMS", status: "nominal", load: 8 },
    { name: "LIFE", status: "nominal", load: 45 },
    { name: "PROP", status: "nominal", load: 0 },
    { name: "SCAN", status: "nominal", load: 22 },
    { name: "WEAP", status: "offline", load: 0 },
  ],
  navTarget: null,
  scanning: false,
  scanProgress: 0,
  scanCooldown: 0,
  scanResults: [],
};

// --- Constants ---

export const NAV_MAX_SPEED = 50;
const NAV_DECEL_DISTANCE = 50;
const NAV_ARRIVAL_THRESHOLD = 0.5;
const NAV_ACCEL_RATE = 10;
const NAV_DECEL_RATE = 15;
export const SCAN_DURATION = 4; // seconds
export const SCAN_COOLDOWN = 8; // seconds
const SECTOR_SIZE = 100;

// --- Movement helpers ---

/** Convert heading angles to a unit direction vector.
 *  Azimuth: rotation in XZ plane (0=+Z, 90=+X). Elevation: pitch (+Y up). */
export function headingToDirection(azimuth: number, elevation: number) {
  const az = (azimuth * Math.PI) / 180;
  const el = (elevation * Math.PI) / 180;
  const cosEl = Math.cos(el);
  return {
    x: Math.sin(az) * cosEl,
    y: Math.sin(el),
    z: Math.cos(az) * cosEl,
  };
}

/** 3D Euclidean distance between two points. */
export function distance3d(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number }
): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
}

/** Compute azimuth & elevation from `from` to `to`. */
export function headingToTarget(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number }
): { azimuth: number; elevation: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const horiz = Math.sqrt(dx * dx + dz * dz);
  const azRad = Math.atan2(dx, dz); // 0=+Z, 90=+X
  const elRad = Math.atan2(dy, horiz);
  const azimuth = ((azRad * 180) / Math.PI + 360) % 360;
  const elevation = (elRad * 180) / Math.PI;
  return {
    azimuth: Math.round(azimuth * 100) / 100,
    elevation: Math.round(elevation * 100) / 100,
  };
}

/** Speed multiplier based on PROP system status. */
export function propSpeedMultiplier(
  systems: ReadonlyArray<SystemStatus>
): number {
  const prop = systems.find((s) => s.name === "PROP");
  if (!prop) return 1;
  if (prop.status === "offline") return 0;
  if (prop.status === "degraded") return 0.5;
  return 1;
}

/** Scan radius based on SCAN system status. */
export function scanRadius(systems: ReadonlyArray<SystemStatus>): number {
  const scan = systems.find((s) => s.name === "SCAN");
  if (!scan) return 200;
  if (scan.status === "offline") return 0;
  if (scan.status === "degraded") return 80;
  return 200;
}

/** Compute PROP system load from velocity. */
export function propLoadForVelocity(velocity: number): number {
  return Math.min(100, Math.round(Math.abs(velocity) / 10));
}

/** Update a named system's load in a systems array. */
export function withSystemLoad(
  systems: ReadonlyArray<SystemStatus>,
  name: string,
  load: number
): SystemStatus[] {
  return systems.map((sys) =>
    sys.name === name ? { ...sys, load: Math.min(100, Math.round(load)) } : sys
  );
}

/** Update PROP system load in a systems array. */
export function withPropLoad(
  systems: ReadonlyArray<SystemStatus>,
  velocity: number
): SystemStatus[] {
  return withSystemLoad(systems, "PROP", propLoadForVelocity(velocity));
}

// --- Procedural anomaly generation ---

const ANOMALY_TYPES: Anomaly["type"][] = [
  "energy-signature",
  "debris-field",
  "distress-signal",
  "gravitational-anomaly",
  "subspace-rift",
  "unknown-contact",
];

const ANOMALY_LABELS: Record<Anomaly["type"], string> = {
  "energy-signature": "Energy Signature",
  "debris-field": "Debris Field",
  "distress-signal": "Distress Signal",
  "gravitational-anomaly": "Gravitational Anomaly",
  "subspace-rift": "Subspace Rift",
  "unknown-contact": "Unknown Contact",
};

/** Deterministic FNV-1a hash from cell coordinates + salt. */
function hash32(x: number, y: number, z: number, salt: number): number {
  let h = 0x811c9dc5;
  const values = [x, y, z, salt];
  for (const v of values) {
    h ^= v & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (v >> 8) & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (v >> 16) & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (v >> 24) & 0xff;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Hash to float in [0, 1). */
function hashFloat(x: number, y: number, z: number, salt: number): number {
  return hash32(x, y, z, salt) / 0x100000000;
}

/** Generate 0-3 anomalies for a given sector cell. */
function generateCellAnomalies(cx: number, cy: number, cz: number): Anomaly[] {
  const countRoll = hashFloat(cx, cy, cz, 0);
  // ~40% chance of 0, ~35% chance of 1, ~15% chance of 2, ~10% chance of 3
  const count =
    countRoll < 0.4 ? 0 : countRoll < 0.75 ? 1 : countRoll < 0.9 ? 2 : 3;

  const anomalies: Anomaly[] = [];
  for (let i = 0; i < count; i++) {
    const typeIdx = Math.floor(
      hashFloat(cx, cy, cz, 100 + i) * ANOMALY_TYPES.length
    );
    const type = ANOMALY_TYPES[typeIdx];
    const px = cx * SECTOR_SIZE + hashFloat(cx, cy, cz, 200 + i) * SECTOR_SIZE;
    const py = cy * SECTOR_SIZE + hashFloat(cx, cy, cz, 300 + i) * SECTOR_SIZE;
    const pz = cz * SECTOR_SIZE + hashFloat(cx, cy, cz, 400 + i) * SECTOR_SIZE;

    anomalies.push({
      id: `anomaly-${cx}-${cy}-${cz}-${i}`,
      type,
      label: ANOMALY_LABELS[type],
      position: {
        x: Math.round(px * 10) / 10,
        y: Math.round(py * 10) / 10,
        z: Math.round(pz * 10) / 10,
      },
    });
  }
  return anomalies;
}

/** Scan for anomalies within `radius` of `center`, iterating overlapping sector cells. */
export function scanForAnomalies(
  center: { x: number; y: number; z: number },
  radius: number
): Anomaly[] {
  const minCx = Math.floor((center.x - radius) / SECTOR_SIZE);
  const maxCx = Math.floor((center.x + radius) / SECTOR_SIZE);
  const minCy = Math.floor((center.y - radius) / SECTOR_SIZE);
  const maxCy = Math.floor((center.y + radius) / SECTOR_SIZE);
  const minCz = Math.floor((center.z - radius) / SECTOR_SIZE);
  const maxCz = Math.floor((center.z + radius) / SECTOR_SIZE);

  const results: Anomaly[] = [];
  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const cellAnomalies = generateCellAnomalies(cx, cy, cz);
        for (const a of cellAnomalies) {
          if (distance3d(center, a.position) <= radius) {
            results.push(a);
          }
        }
      }
    }
  }
  return results;
}

// --- Tick (simulation step) ---

/** Advance ship state by dt seconds. Handles auto-nav, position, and scan timer. */
export function tick(state: ShipState, dt: number): ShipState {
  if (state.power !== "online") return state;

  let { velocity, heading, scanning, scanProgress, scanCooldown } = state;
  const { navTarget } = state;
  let systems = state.systems;

  // --- Auto-navigation ---
  if (navTarget !== null) {
    const dist = distance3d(state.position, navTarget.destination);

    if (dist <= NAV_ARRIVAL_THRESHOLD) {
      // Arrived: snap to destination
      return {
        ...state,
        position: { ...navTarget.destination },
        velocity: 0,
        navTarget: null,
        heading,
        systems: withPropLoad(systems, 0),
        scanning,
        scanProgress,
        scanCooldown: Math.max(0, scanCooldown - dt),
      };
    }

    const speedMult = propSpeedMultiplier(systems);
    if (speedMult > 0) {
      // Steer toward target
      heading = headingToTarget(state.position, navTarget.destination);

      // Compute target velocity: decelerate within NAV_DECEL_DISTANCE
      const maxSpd = navTarget.maxSpeed * speedMult;
      const decelSpeed = (dist / NAV_DECEL_DISTANCE) * maxSpd;
      const targetVel = Math.min(maxSpd, decelSpeed);

      // Accelerate or decelerate toward target velocity
      if (velocity < targetVel) {
        velocity = Math.min(targetVel, velocity + NAV_ACCEL_RATE * dt);
      } else if (velocity > targetVel) {
        velocity = Math.max(targetVel, velocity - NAV_DECEL_RATE * dt);
      }
    }
    // If PROP offline (speedMult === 0), we just drift with current velocity
  }

  // --- Position advancement ---
  systems = withPropLoad(systems, velocity);

  if (velocity !== 0) {
    const dir = headingToDirection(heading.azimuth, heading.elevation);
    const d = velocity * dt;
    const position = {
      x: state.position.x + dir.x * d,
      y: state.position.y + dir.y * d,
      z: state.position.z + dir.z * d,
    };

    // --- Scan timer ---
    if (scanning) {
      scanProgress = Math.min(100, scanProgress + (dt / SCAN_DURATION) * 100);
      const scanLoad = (scanProgress / 100) * 60 + 20;
      systems = withSystemLoad(systems, "SCAN", scanLoad);
      if (scanProgress >= 100) {
        scanning = false;
        scanCooldown = SCAN_COOLDOWN;
        // Restore SCAN load to baseline
        systems = withSystemLoad(systems, "SCAN", 22);
      }
    } else if (scanCooldown > 0) {
      scanCooldown = Math.max(0, scanCooldown - dt);
    }

    return {
      ...state,
      position,
      velocity,
      heading,
      navTarget,
      systems,
      scanning,
      scanProgress,
      scanCooldown,
    };
  }

  // --- Scan timer (when stationary) ---
  if (scanning) {
    scanProgress = Math.min(100, scanProgress + (dt / SCAN_DURATION) * 100);
    const scanLoad = (scanProgress / 100) * 60 + 20;
    systems = withSystemLoad(systems, "SCAN", scanLoad);
    if (scanProgress >= 100) {
      scanning = false;
      scanCooldown = SCAN_COOLDOWN;
      systems = withSystemLoad(systems, "SCAN", 22);
    }
  } else if (scanCooldown > 0) {
    scanCooldown = Math.max(0, scanCooldown - dt);
  }

  // Check if anything actually changed
  const changed =
    systems !== state.systems ||
    velocity !== state.velocity ||
    heading !== state.heading ||
    navTarget !== state.navTarget ||
    scanning !== state.scanning ||
    scanProgress !== state.scanProgress ||
    scanCooldown !== state.scanCooldown;

  if (!changed) return state;

  return {
    ...state,
    velocity,
    heading,
    navTarget,
    systems,
    scanning,
    scanProgress,
    scanCooldown,
  };
}

// --- Ship Service (Effect Context) ---

export class ShipService extends Context.Tag("ShipService")<
  ShipService,
  {
    readonly getState: Effect.Effect<ShipState>;
    readonly updateState: (
      fn: (s: ShipState) => ShipState
    ) => Effect.Effect<ShipState>;
    readonly addAlert: (
      severity: Alert["severity"],
      message: string
    ) => Effect.Effect<void>;
    readonly subscribe: (fn: (s: ShipState) => void) => () => void;
    readonly stateChanges: Stream.Stream<ShipState>;
  }
>() {}

// --- Live implementation using Ref ---

export const makeShipService = Effect.gen(function* () {
  const ref = yield* Ref.make(initialShipState);
  const hub = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const listeners = new Set<(s: ShipState) => void>();
      return {
        subscribe: (fn: (s: ShipState) => void) => {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        notify: (s: ShipState) => listeners.forEach((fn) => fn(s)),
      };
    }),
    () => Effect.void
  );

  const getState = Ref.get(ref);

  const updateState = (fn: (s: ShipState) => ShipState) =>
    Effect.gen(function* () {
      const next = yield* Ref.updateAndGet(ref, fn);
      hub.notify(next);
      return next;
    });

  const addAlert = (severity: Alert["severity"], message: string) =>
    updateState((s) => ({
      ...s,
      alerts: [
        { id: crypto.randomUUID(), severity, message, timestamp: Date.now() },
        ...s.alerts.slice(0, 49),
      ],
    })).pipe(Effect.asVoid);

  const stateChanges = Stream.async<ShipState>((emit) => {
    const unsub = hub.subscribe((s) => {
      emit.single(s);
    });
    return Effect.sync(unsub);
  });

  return {
    getState,
    updateState,
    addAlert,
    subscribe: hub.subscribe,
    stateChanges,
  } as const;
});

export const ShipServiceLive = Layer.scoped(ShipService, makeShipService);
