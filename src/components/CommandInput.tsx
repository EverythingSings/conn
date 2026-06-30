"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { Effect } from "effect";
import { ShipService, type ShipState } from "@/lib/runtime";
import { useEffectRunner } from "@/lib/hooks";

const HISTORY_KEY = "ship-cmd-history";
const MAX_HISTORY = 100;

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveHistory(h: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, MAX_HISTORY)));
  } catch {
    // storage full or unavailable
  }
}

export function CommandInput() {
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>(loadHistory);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const run = useEffectRunner();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const execute = useCallback(
    async (cmd: string) => {
      const trimmed = cmd.trim();
      if (!trimmed) return;

      setHistory((h) => {
        const next = [cmd, ...h.slice(0, MAX_HISTORY - 1)];
        saveHistory(next);
        return next;
      });
      setHistoryIndex(-1);

      try {
        const res = await fetch("/api/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: trimmed }),
        });
        const json = (await res.json()) as { ok: boolean; state: ShipState };
        if (json.ok) {
          await run(
            Effect.gen(function* () {
              const svc = yield* ShipService;
              yield* svc.updateState(() => json.state);
            })
          );
        }
      } catch {
        await run(
          Effect.gen(function* () {
            const svc = yield* ShipService;
            yield* svc.addAlert("warn", "Command failed — server unreachable");
          })
        ).catch(() => {});
      }
    },
    [run]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      execute(input);
      setInput("");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (historyIndex < history.length - 1) {
        const next = historyIndex + 1;
        setHistoryIndex(next);
        setInput(history[next]);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex > 0) {
        const next = historyIndex - 1;
        setHistoryIndex(next);
        setInput(history[next]);
      } else {
        setHistoryIndex(-1);
        setInput("");
      }
    }
  };

  return (
    <div className="relative flex items-center gap-2 px-4 py-2 bg-bulkhead border-t border-trim text-xs">
      <span className="text-phosphor-dim">&gt;</span>
      <input
        ref={inputRef}
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        className="flex-1 bg-transparent outline-none text-phosphor caret-phosphor font-mono placeholder:text-phosphor-dim"
        placeholder="enter command..."
        spellCheck={false}
        autoComplete="off"
        data-testid="command-input"
      />
    </div>
  );
}
