import { NextResponse } from "next/server";
import { type ShipState, type Alert, initialShipState, tick, distance3d } from "@/lib/runtime";
import { executeCommand } from "@/lib/engine";
import { tickEncounters } from "@/lib/encounters";
import { SIGNAL_CHAPTERS } from "@/lib/signal-data";

// --- Module-level singleton state ---

let state: ShipState = { ...initialShipState };
let lastTick: number = Date.now();

function applyTick() {
  const now = Date.now();
  const dt = (now - lastTick) / 1000;
  lastTick = now;
  if (dt > 0) {
    state = tick(state, dt);
    state = tickEncounters(state, dt);
    state = tickSignal(state);
  }
}

/** Check for signal waypoint arrival and advance story. */
function tickSignal(s: ShipState): ShipState {
  if (!s.signal.active || !s.signal.targetPosition) return s;
  if (s.destroyed) return s;

  const dist = distance3d(s.position, s.signal.targetPosition);
  if (dist > 0.5) return s;

  // Arrived at waypoint
  const chapterIdx = s.signal.chapter - 1;
  const chapter = SIGNAL_CHAPTERS[chapterIdx];
  if (!chapter) return s;

  const wp = chapter.waypoints[s.signal.waypoint];
  if (!wp) return s;

  const coherenceCost = wp.dangerLevel * 3;
  const newCoherence = Math.max(0, s.coherence - coherenceCost);

  const fragmentAlert: Alert = {
    id: `signal-frag-${Date.now()}`,
    severity: "critical",
    message: wp.fragment,
    timestamp: Date.now(),
  };

  const fragments = [...s.signal.fragments, wp.fragment];

  // Advance to next waypoint or next chapter
  const nextWpIdx = s.signal.waypoint + 1;
  if (nextWpIdx < chapter.waypoints.length) {
    const nextWp = chapter.waypoints[nextWpIdx];
    return {
      ...s,
      coherence: newCoherence,
      alerts: [fragmentAlert, ...s.alerts].slice(0, 50),
      signal: {
        ...s.signal,
        waypoint: nextWpIdx,
        targetPosition: { ...nextWp.position },
        arrived: false,
        fragments,
      },
    };
  }

  // Next chapter
  const nextChapterIdx = chapterIdx + 1;
  if (nextChapterIdx < SIGNAL_CHAPTERS.length) {
    const nextChapter = SIGNAL_CHAPTERS[nextChapterIdx];
    const nextChapterWp = nextChapter.waypoints[0];
    const chapterAlert: Alert = {
      id: `signal-chapter-${Date.now()}`,
      severity: "critical",
      message: `Chapter ${nextChapterIdx + 1}: ${nextChapter.name}`,
      timestamp: Date.now(),
    };
    return {
      ...s,
      coherence: newCoherence,
      alerts: [chapterAlert, fragmentAlert, ...s.alerts].slice(0, 50),
      signal: {
        active: true,
        chapter: nextChapterIdx + 1,
        waypoint: 0,
        totalWaypoints: nextChapter.waypoints.length,
        targetPosition: { ...nextChapterWp.position },
        arrived: false,
        fragments,
      },
    };
  }

  // Story complete
  const completeAlert: Alert = {
    id: `signal-complete-${Date.now()}`,
    severity: "critical",
    message: "The Signal has ended. Or perhaps it has just begun.",
    timestamp: Date.now(),
  };
  return {
    ...s,
    coherence: newCoherence,
    alerts: [completeAlert, fragmentAlert, ...s.alerts].slice(0, 50),
    signal: {
      active: false,
      chapter: SIGNAL_CHAPTERS.length,
      waypoint: 0,
      totalWaypoints: 0,
      targetPosition: null,
      arrived: true,
      fragments,
    },
  };
}

// --- GET /api/command — query current state ---

export async function GET() {
  applyTick();
  return NextResponse.json({ ok: true, state });
}

// --- POST /api/command — execute a command ---

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("command" in body) ||
    typeof (body as Record<string, unknown>).command !== "string"
  ) {
    return NextResponse.json(
      { ok: false, error: 'Missing "command" string in request body' },
      { status: 400 },
    );
  }

  const command = (body as Record<string, unknown>).command as string;

  applyTick();
  const result = executeCommand(state, command);
  state = result.state;

  return NextResponse.json({
    ok: true,
    alerts: result.newAlerts.map((a) => ({
      severity: a.severity,
      message: a.message,
      timestamp: a.timestamp,
    })),
    state,
  });
}
