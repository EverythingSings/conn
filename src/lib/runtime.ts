import { Effect, Layer, Context, Ref, Stream } from "effect";

// --- Balance Constants ---

export const COHERENCE_DISTANCE_THRESHOLD = 500;
export const COHERENCE_DISTANCE_DRAIN = 0.1;
export const COHERENCE_RECOVERY_RATE = 0.5;
export const COHERENCE_RECOVERY_RADIUS = 200;
export const COHERENCE_MIN_FROM_DISTANCE = 5;
export const JUMP_COOLDOWN = 30;
export const JUMP_COHERENCE_COST = 5;
export const REPAIR_DURATION = 10;
export const LIFE_SUPPORT_TIMER = 120;
export const ENCOUNTER_TRIGGER_RADIUS = 30;
export const DISTRESS_TIMER = 20;
export const RIFT_DRAIN_RATE = 2;
export const PURSUIT_SPEED = 20;
export const PURSUIT_DAMAGE_RADIUS = 5;
export const PURSUIT_DAMAGE = 15;
export const GARBLE_THRESHOLD = 50;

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

export interface Encounter {
  readonly id: string;
  readonly anomalyId: string;
  readonly type: Anomaly["type"];
  readonly status: "approaching" | "active" | "resolved";
  readonly position: { x: number; y: number; z: number };
  readonly timer: number;
  readonly data: EncounterData;
}

export type EncounterData =
  | { kind: "distress"; hailed: boolean; outcome: "pending" | "success" | "failure" }
  | { kind: "rift"; drainRate: number }
  | { kind: "contact"; hostile: boolean }
  | { kind: "gravity"; pullStrength: number; pullDirection: { az: number; el: number } }
  | { kind: "debris"; damageOnEnter: number }
  | { kind: "energy"; scanBonus: number };

export interface PursuitEntity {
  readonly id: string;
  readonly position: { x: number; y: number; z: number };
  readonly speed: number;
  readonly label: string;
}

export interface SignalState {
  readonly active: boolean;
  readonly chapter: number;
  readonly waypoint: number;
  readonly totalWaypoints: number;
  readonly targetPosition: { x: number; y: number; z: number } | null;
  readonly arrived: boolean;
  readonly fragments: ReadonlyArray<string>;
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
  readonly hull: number;
  readonly coherence: number;
  readonly destroyed: boolean;
  readonly encounters: ReadonlyArray<Encounter>;
  readonly pursuitEntities: ReadonlyArray<PursuitEntity>;
  readonly jumpCooldown: number;
  readonly signal: SignalState;
  readonly lifeSupportTimer: number;
  readonly repairTarget: string | null;
  readonly repairTimer: number;
  readonly phantomBlips: ReadonlyArray<Anomaly>;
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

export const initialSignalState: SignalState = {
  active: false,
  chapter: 0,
  waypoint: 0,
  totalWaypoints: 0,
  targetPosition: null,
  arrived: false,
  fragments: [],
};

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
  hull: 100,
  coherence: 100,
  destroyed: false,
  encounters: [],
  pursuitEntities: [],
  jumpCooldown: 0,
  signal: initialSignalState,
  lifeSupportTimer: -1,
  repairTarget: null,
  repairTimer: 0,
  phantomBlips: [],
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

/** Generate phantom blips when coherence < 50. */
function generatePhantomBlips(state: ShipState): ReadonlyArray<Anomaly> {
  if (state.coherence >= GARBLE_THRESHOLD) return [];
  const count = Math.floor((GARBLE_THRESHOLD - state.coherence) / 10);
  if (count <= 0) return [];
  const blips: Anomaly[] = [];
  const types: Anomaly["type"][] = [
    "unknown-contact", "subspace-rift", "distress-signal", "gravitational-anomaly",
  ];
  const labels: Record<string, string> = {
    "unknown-contact": "Unknown Contact",
    "subspace-rift": "Subspace Rift",
    "distress-signal": "Distress Signal",
    "gravitational-anomaly": "Gravitational Anomaly",
  };
  for (let i = 0; i < count; i++) {
    const seed = (Date.now() + i * 7919) % 65536;
    const angle = (seed / 65536) * Math.PI * 2;
    const dist = 20 + (seed % 150);
    const type = types[seed % types.length];
    blips.push({
      id: `phantom-${i}-${seed}`,
      type,
      label: labels[type],
      position: {
        x: state.position.x + Math.cos(angle) * dist,
        y: state.position.y,
        z: state.position.z + Math.sin(angle) * dist,
      },
    });
  }
  return blips;
}

/** Advance ship state by dt seconds. Handles auto-nav, position, and scan timer. */
export function tick(state: ShipState, dt: number): ShipState {
  if (state.destroyed) return state;
  if (state.power !== "online") return state;

  let { velocity, heading, scanning, scanProgress, scanCooldown, scanResults } =
    state;
  const { navTarget } = state;
  let systems = state.systems;
  let hull = state.hull;
  let coherence = state.coherence;
  const jumpCooldown = Math.max(0, state.jumpCooldown - dt);
  let lifeSupportTimer = state.lifeSupportTimer;
  let repairTarget = state.repairTarget;
  let repairTimer = state.repairTimer;
  let destroyed: boolean = state.destroyed;
  const alerts: Alert[] = [];

  // --- Coherence distance drain ---
  const distFromOrigin = distance3d(state.position, { x: 0, y: 0, z: 0 });
  if (distFromOrigin > COHERENCE_DISTANCE_THRESHOLD) {
    const drain = COHERENCE_DISTANCE_DRAIN * (distFromOrigin / 1000) * dt;
    coherence = Math.max(COHERENCE_MIN_FROM_DISTANCE, coherence - drain);
  }

  // --- Coherence recovery (stationary, near origin) ---
  if (state.velocity === 0 && distFromOrigin < COHERENCE_RECOVERY_RADIUS) {
    const commsSys = systems.find((s) => s.name === "COMMS");
    const commsMultiplier = commsSys?.status === "offline" ? 0
      : commsSys?.status === "degraded" ? 0.5
      : 1;
    coherence = Math.min(100, coherence + COHERENCE_RECOVERY_RATE * commsMultiplier * dt);
  }

  // --- LIFE support countdown ---
  const lifeSys = systems.find((s) => s.name === "LIFE");
  if (lifeSys?.status === "offline") {
    if (lifeSupportTimer < 0) {
      lifeSupportTimer = LIFE_SUPPORT_TIMER;
    }
    lifeSupportTimer = Math.max(0, lifeSupportTimer - dt);
    if (lifeSupportTimer <= 60 && lifeSupportTimer + dt > 60) {
      alerts.push({
        id: `life-warn-${Date.now()}`, severity: "critical",
        message: "LIFE SUPPORT CRITICAL", timestamp: Date.now(),
      });
    }
    if (lifeSupportTimer <= 30 && lifeSupportTimer + dt > 30) {
      alerts.push({
        id: `life-imminent-${Date.now()}`, severity: "critical",
        message: "FAILURE IMMINENT", timestamp: Date.now(),
      });
    }
    if (lifeSupportTimer <= 0) {
      hull = 0;
      destroyed = true;
    }
  } else {
    lifeSupportTimer = -1;
  }

  // --- Repair timer ---
  if (repairTarget !== null && repairTimer > 0) {
    repairTimer = Math.max(0, repairTimer - dt);
    if (repairTimer <= 0) {
      const target = repairTarget;
      systems = systems.map((sys) => {
        if (sys.name !== target) return sys;
        const newStatus = sys.status === "offline" ? "degraded" as const : "nominal" as const;
        return { ...sys, status: newStatus };
      });
      alerts.push({
        id: `repair-done-${Date.now()}`, severity: "info",
        message: `${target} repaired to ${systems.find(s => s.name === target)?.status ?? "nominal"}`,
        timestamp: Date.now(),
      });
      repairTarget = null;
    }
  }

  // --- Hull destroyed check ---
  if (hull <= 0) {
    destroyed = true;
  }

  // --- Phantom blips regeneration ---
  const phantomBlips = generatePhantomBlips(state);

  // --- Auto-navigation ---
  if (navTarget !== null) {
    const dist = distance3d(state.position, navTarget.destination);

    if (dist <= NAV_ARRIVAL_THRESHOLD) {
      // Arrived: snap to destination
      const arrivalState: ShipState = {
        ...state,
        position: { ...navTarget.destination },
        velocity: 0,
        navTarget: null,
        heading,
        systems: withPropLoad(systems, 0),
        scanning,
        scanProgress,
        scanCooldown: Math.max(0, scanCooldown - dt),
        scanResults,
        hull, coherence, destroyed, jumpCooldown,
        lifeSupportTimer, repairTarget, repairTimer, phantomBlips,
        alerts: alerts.length > 0 ? [...alerts, ...state.alerts].slice(0, 50) : state.alerts,
      };
      return arrivalState;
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

    // When navigating, don't overshoot the target
    if (navTarget !== null) {
      const distToTarget = distance3d(state.position, navTarget.destination);
      if (d >= distToTarget) {
        const snapState: ShipState = {
          ...state,
          position: { ...navTarget.destination },
          velocity: 0,
          navTarget: null,
          heading,
          systems: withPropLoad(systems, 0),
          scanning,
          scanProgress,
          scanCooldown: Math.max(0, scanCooldown - dt),
          scanResults,
          hull, coherence, destroyed, jumpCooldown,
          lifeSupportTimer, repairTarget, repairTimer, phantomBlips,
          alerts: alerts.length > 0 ? [...alerts, ...state.alerts].slice(0, 50) : state.alerts,
        };
        return snapState;
      }
    }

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
        scanResults = scanForAnomalies(position, scanRadius(systems));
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
      scanResults,
      hull, coherence, destroyed, jumpCooldown,
      lifeSupportTimer, repairTarget, repairTimer, phantomBlips,
      alerts: alerts.length > 0 ? [...alerts, ...state.alerts].slice(0, 50) : state.alerts,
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
      scanResults = scanForAnomalies(state.position, scanRadius(systems));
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
    scanCooldown !== state.scanCooldown ||
    scanResults !== state.scanResults ||
    hull !== state.hull ||
    coherence !== state.coherence ||
    destroyed !== state.destroyed ||
    jumpCooldown !== state.jumpCooldown ||
    lifeSupportTimer !== state.lifeSupportTimer ||
    repairTarget !== state.repairTarget ||
    repairTimer !== state.repairTimer ||
    phantomBlips !== state.phantomBlips ||
    alerts.length > 0;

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
    scanResults,
    hull, coherence, destroyed, jumpCooldown,
    lifeSupportTimer, repairTarget, repairTimer, phantomBlips,
    alerts: alerts.length > 0 ? [...alerts, ...state.alerts].slice(0, 50) : state.alerts,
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
