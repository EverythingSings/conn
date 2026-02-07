import {
  type ShipState,
  type Encounter,
  type PursuitEntity,
  type Alert,
  type Anomaly,
  distance3d,
  headingToTarget,
  ENCOUNTER_TRIGGER_RADIUS,
  DISTRESS_TIMER,
  RIFT_DRAIN_RATE,
  PURSUIT_SPEED,
  PURSUIT_DAMAGE_RADIUS,
  PURSUIT_DAMAGE,
} from "./runtime";
import { applyDamage } from "./damage";

/** FNV-1a hash for deterministic encounter seeding. */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function createEncounterForAnomaly(anomaly: Anomaly): Encounter {
  const seed = hashString(anomaly.id);
  const frac = (seed & 0xffff) / 0x10000;

  switch (anomaly.type) {
    case "distress-signal":
      return {
        id: `enc-${anomaly.id}`,
        anomalyId: anomaly.id,
        type: anomaly.type,
        status: "active",
        position: { ...anomaly.position },
        timer: DISTRESS_TIMER,
        data: { kind: "distress", hailed: false, outcome: "pending" },
      };
    case "subspace-rift":
      return {
        id: `enc-${anomaly.id}`,
        anomalyId: anomaly.id,
        type: anomaly.type,
        status: "active",
        position: { ...anomaly.position },
        timer: -1,
        data: { kind: "rift", drainRate: RIFT_DRAIN_RATE },
      };
    case "unknown-contact":
      return {
        id: `enc-${anomaly.id}`,
        anomalyId: anomaly.id,
        type: anomaly.type,
        status: "active",
        position: { ...anomaly.position },
        timer: -1,
        data: { kind: "contact", hostile: frac < 0.4 },
      };
    case "gravitational-anomaly":
      return {
        id: `enc-${anomaly.id}`,
        anomalyId: anomaly.id,
        type: anomaly.type,
        status: "active",
        position: { ...anomaly.position },
        timer: -1,
        data: {
          kind: "gravity",
          pullStrength: 5 + frac * 10,
          pullDirection: (() => {
            const h = headingToTarget({ x: 0, y: 0, z: 0 }, anomaly.position);
            return { az: h.azimuth, el: h.elevation };
          })(),
        },
      };
    case "debris-field":
      return {
        id: `enc-${anomaly.id}`,
        anomalyId: anomaly.id,
        type: anomaly.type,
        status: "active",
        position: { ...anomaly.position },
        timer: -1,
        data: { kind: "debris", damageOnEnter: 10 + Math.floor(frac * 10) },
      };
    case "energy-signature":
      return {
        id: `enc-${anomaly.id}`,
        anomalyId: anomaly.id,
        type: anomaly.type,
        status: "active",
        position: { ...anomaly.position },
        timer: -1,
        data: { kind: "energy", scanBonus: 50 + Math.floor(frac * 100) },
      };
  }
}

/** Process encounter logic each tick. Pure function. */
export function tickEncounters(state: ShipState, dt: number): ShipState {
  if (state.destroyed) return state;

  let encounters = [...state.encounters];
  const pursuitEntities = [...state.pursuitEntities];
  let shields = state.shields;
  let hull = state.hull;
  let coherence = state.coherence;
  let destroyed: boolean = state.destroyed;
  let scanCooldown = state.scanCooldown;
  const alerts: Alert[] = [];

  const dangerBonus = state.signal.active ? state.signal.chapter : 0;
  const triggerRadius = ENCOUNTER_TRIGGER_RADIUS + dangerBonus * 5;

  // --- Activate new encounters from scan results ---
  for (const anomaly of state.scanResults) {
    const dist = distance3d(state.position, anomaly.position);
    if (dist < triggerRadius) {
      const existing = encounters.find((e) => e.anomalyId === anomaly.id);
      if (!existing) {
        const enc = createEncounterForAnomaly(anomaly);
        encounters.push(enc);

        // Immediate effects on activation
        if (enc.data.kind === "debris") {
          const dmgResult = applyDamage(
            { ...state, shields, hull },
            enc.data.damageOnEnter,
          );
          shields = dmgResult.shields;
          hull = dmgResult.hull;
          destroyed = dmgResult.destroyed;
          alerts.push({
            id: `enc-debris-${Date.now()}`,
            severity: "warn",
            message: `Debris impact — shields ${Math.round(shields)}%${hull < state.hull ? ` hull ${Math.round(hull)}%` : ""}`,
            timestamp: Date.now(),
          });
          // Debris resolves immediately
          encounters = encounters.map((e) =>
            e.id === enc.id ? { ...e, status: "resolved" as const } : e,
          );
        } else if (enc.data.kind === "energy") {
          scanCooldown = Math.max(0, scanCooldown - 4);
          alerts.push({
            id: `enc-energy-${Date.now()}`,
            severity: "info",
            message: "Energy surge — scan systems boosted",
            timestamp: Date.now(),
          });
          encounters = encounters.map((e) =>
            e.id === enc.id ? { ...e, status: "resolved" as const } : e,
          );
        } else if (enc.data.kind === "distress") {
          alerts.push({
            id: `enc-distress-${Date.now()}`,
            severity: "warn",
            message: "Distress signal detected — use 'hail' to respond",
            timestamp: Date.now(),
          });
        } else if (enc.data.kind === "rift") {
          alerts.push({
            id: `enc-rift-${Date.now()}`,
            severity: "warn",
            message: "Subspace rift — coherence draining. Move away.",
            timestamp: Date.now(),
          });
        } else if (enc.data.kind === "contact" && enc.data.hostile) {
          pursuitEntities.push({
            id: `pursuit-${anomaly.id}`,
            position: { ...anomaly.position },
            speed: PURSUIT_SPEED + dangerBonus * 2,
            label: "Hostile Contact",
          });
          alerts.push({
            id: `enc-hostile-${Date.now()}`,
            severity: "critical",
            message: "Hostile contact — evade or engage",
            timestamp: Date.now(),
          });
        } else if (enc.data.kind === "contact" && !enc.data.hostile) {
          alerts.push({
            id: `enc-contact-${Date.now()}`,
            severity: "info",
            message: "Contact — non-hostile",
            timestamp: Date.now(),
          });
          encounters = encounters.map((e) =>
            e.id === enc.id ? { ...e, status: "resolved" as const } : e,
          );
        } else if (enc.data.kind === "gravity") {
          alerts.push({
            id: `enc-gravity-${Date.now()}`,
            severity: "warn",
            message: "Gravitational anomaly — drift detected",
            timestamp: Date.now(),
          });
        }
      }
    }
  }

  // --- Process active encounters ---
  encounters = encounters.map((enc) => {
    if (enc.status === "resolved") return enc;

    const dist = distance3d(state.position, enc.position);

    switch (enc.data.kind) {
      case "distress": {
        if (enc.timer <= 0 && enc.data.outcome === "pending") {
          coherence = Math.max(0, coherence - 15);
          alerts.push({
            id: `enc-distress-expired-${Date.now()}`,
            severity: "warn",
            message: "Distress signal lost — coherence -15",
            timestamp: Date.now(),
          });
          return { ...enc, status: "resolved" as const, data: { ...enc.data, outcome: "failure" as const } };
        }
        if (enc.data.outcome !== "pending") return { ...enc, status: "resolved" as const };
        return { ...enc, timer: enc.timer - dt };
      }
      case "rift": {
        if (dist < triggerRadius) {
          coherence = Math.max(0, coherence - enc.data.drainRate * dt);
        } else {
          return { ...enc, status: "resolved" as const };
        }
        return enc;
      }
      case "gravity": {
        if (dist < 50) {
          // Gentle heading drift effect — handled via velocity drift in position
          // Just drain coherence slightly
          coherence = Math.max(0, coherence - 0.3 * dt);
        } else {
          return { ...enc, status: "resolved" as const };
        }
        return enc;
      }
      default:
        return enc;
    }
  });

  // --- Process pursuit entities ---
  const survivingPursuits: PursuitEntity[] = [];
  for (const pe of pursuitEntities) {
    const dist = distance3d(state.position, pe.position);
    if (dist <= PURSUIT_DAMAGE_RADIUS) {
      // Impact
      const dmgResult = applyDamage({ ...state, shields, hull }, PURSUIT_DAMAGE);
      shields = dmgResult.shields;
      hull = dmgResult.hull;
      destroyed = dmgResult.destroyed;
      coherence = Math.max(0, coherence - 10);
      alerts.push({
        id: `pursuit-impact-${Date.now()}`,
        severity: "critical",
        message: `${pe.label} impact — hull ${Math.round(hull)}%`,
        timestamp: Date.now(),
      });
      // Resolve the corresponding encounter
      encounters = encounters.map((e) =>
        e.anomalyId === pe.id.replace("pursuit-", "")
          ? { ...e, status: "resolved" as const }
          : e,
      );
    } else {
      // Move toward player
      const dx = state.position.x - pe.position.x;
      const dy = state.position.y - pe.position.y;
      const dz = state.position.z - pe.position.z;
      const moveDist = pe.speed * dt;
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;
      survivingPursuits.push({
        ...pe,
        position: {
          x: pe.position.x + nx * moveDist,
          y: pe.position.y + ny * moveDist,
          z: pe.position.z + nz * moveDist,
        },
      });
    }
  }

  // Clean up resolved encounters
  encounters = encounters.filter((e) => e.status !== "resolved");

  const newAlerts = alerts.length > 0
    ? [...alerts, ...state.alerts].slice(0, 50)
    : state.alerts;

  return {
    ...state,
    encounters,
    pursuitEntities: survivingPursuits,
    shields,
    hull,
    coherence,
    destroyed,
    scanCooldown,
    alerts: newAlerts,
  };
}
