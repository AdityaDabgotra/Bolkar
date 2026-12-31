import assert from "node:assert/strict";
import test from "node:test";
import { initial, type PanelState, shortcut, transition } from "../src/core/panel.ts";

function tick(state: PanelState) {
  return transition(state, { type: "tick", generation: state.generation, step: state.step });
}

test("a shortcut is a single supported panel key", () => {
  assert.equal(shortcut([]), "Ctrl+Alt+Space");
  assert.equal(shortcut(["--panel-key=K"]), "Ctrl+Alt+K");
  for (const value of ["", "Esc", "Enter", "K+Tab", "1", "Shift+Escape"]) {
    assert.throws(() => shortcut([`--panel-key=${value}`]));
  }
});

test("pause, resume, replacement and stop invalidate pending callbacks", () => {
  const active = transition(initial, { type: "submit", input: "search" });
  const pending = { type: "tick", generation: active.generation, step: 0 } as const;
  const paused = transition(active, { type: "pause" });
  assert.equal(tick(paused), paused);
  const resumed = transition(paused, { type: "resume" });
  assert.equal(transition(resumed, pending), resumed);
  const next = transition(resumed, { type: "submit", input: "again" });
  assert.equal(transition(next, pending), next);
  const stopped = transition(next, { type: "stop" });
  assert.equal(stopped.phase, "Stopped");
  assert.equal(tick(stopped), stopped);
  assert.equal(transition(stopped, { type: "resume" }), stopped);
});

test("only simulation events are logged and modes stay fixed during a task", () => {
  for (const mode of ["GUIDE", "ACT"] as const) {
    const chosen = transition(initial, { type: "mode", mode });
    const started = transition(chosen, { type: "submit", input: "<private>" });
    assert.equal(transition(started, { type: "mode", mode: "ACT" }), started);
    const complete = tick(tick(tick(started)));
    assert.equal(complete.phase, "Complete");
    assert.equal(tick(complete), complete);
    assert.deepEqual(
      complete.events.map((entry) => entry.id),
      [0, 1, 2, 3],
    );
    assert.equal(JSON.stringify(complete).includes("<private>"), false);
  }
  for (const input of ["  ", "x".repeat(501)]) {
    assert.equal(transition(initial, { type: "submit", input }), initial);
  }
});
