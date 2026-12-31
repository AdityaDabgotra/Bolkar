export type Mode = "GUIDE" | "ACT";
export type Phase = "Ready" | "Running" | "Paused" | "Stopped" | "Complete";
export type PanelState = {
  phase: Phase;
  mode: Mode;
  generation: number;
  step: number;
  events: { id: number; message: string }[];
};
export type Command =
  | { type: "submit"; input: string }
  | { type: "mode"; mode: Mode }
  | { type: "tick"; generation: number; step: number }
  | { type: "pause" | "resume" | "stop" };

export const initial: PanelState = {
  phase: "Ready",
  mode: "GUIDE",
  generation: 0,
  step: 0,
  events: [],
};

export function shortcut(args: string[]): string {
  const value = args.find((arg) => arg.startsWith("--panel-key="))?.slice(12) ?? "Space";
  if (!/^(Space|[A-Z])$/.test(value)) throw new Error("Invalid panel key");
  return `Ctrl+Alt+${value}`;
}

export function transition(state: PanelState, command: Command): PanelState {
  const active = state.phase === "Running" || state.phase === "Paused";
  const next = state.generation + 1;
  function status(phase: Phase): PanelState {
    return {
      ...state,
      generation: next,
      phase,
      events: [...state.events, { id: state.events.length, message: phase }],
    };
  }
  switch (command.type) {
    case "mode":
      return active ? state : { ...initial, generation: next, mode: command.mode };
    case "submit":
      if (!command.input.trim() || command.input.length > 500) return state;
      return {
        ...state,
        generation: next,
        phase: "Running",
        step: 0,
        events: [{ id: 0, message: `${state.mode} simulation started` }],
      };
    case "stop":
      return active ? status("Stopped") : state;
    case "pause":
      return state.phase === "Running" ? status("Paused") : state;
    case "resume":
      return state.phase === "Paused" ? { ...status("Running"), step: 0 } : state;
    case "tick": {
      if (
        state.phase !== "Running" ||
        state.generation !== command.generation ||
        command.step !== state.step
      )
        return state;
      const steps = [
        "Inspected the sample window",
        state.mode === "GUIDE" ? "Highlighted Search" : "Simulated a click on Search",
        "Verified the sample target",
      ];
      const event = steps[state.step];
      if (!event) return state;
      const step = state.step + 1;
      return {
        ...state,
        step,
        phase: step === steps.length ? "Complete" : state.phase,
        events: [...state.events, { id: state.events.length, message: event }],
      };
    }
  }
}
