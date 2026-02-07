import { NextResponse } from "next/server";
import { type ShipState, initialShipState, tick } from "@/lib/runtime";
import { executeCommand } from "@/lib/engine";

// --- Module-level singleton state ---

let state: ShipState = { ...initialShipState };
let lastTick: number = Date.now();

function applyTick() {
  const now = Date.now();
  const dt = (now - lastTick) / 1000;
  lastTick = now;
  if (dt > 0) {
    state = tick(state, dt);
  }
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
      { status: 400 }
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
      { status: 400 }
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
