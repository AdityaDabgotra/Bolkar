import { useEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { initial, transition } from "./core/panel.ts";

const key = new URLSearchParams(location.search).get("key");

function Panel() {
  const [state, dispatch] = useReducer(transition, initial);
  const [input, setInput] = useState("Find the search box");
  const { phase, mode, generation, step, events } = state;
  const running = phase === "Running";
  const active = running || phase === "Paused";
  const found = step >= 2 && phase !== "Stopped";

  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => dispatch({ type: "tick", generation, step }), 1500);
    return () => clearTimeout(id);
  }, [running, generation, step]);

  return (
    <main>
      <header>
        <strong>
          <span aria-hidden="true">◍</span> Bolkar
        </strong>
        <small>{key || "Shortcut unavailable"}</small>
      </header>
      <h1>Try a guided search</h1>
      <p>Local simulation only. Both modes use the sample window below.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (input.trim()) dispatch({ type: "submit", input });
        }}
      >
        <fieldset disabled={active}>
          <legend>Mode</legend>
          {(["GUIDE", "ACT"] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="mode"
                checked={mode === value}
                onChange={() => dispatch({ type: "mode", mode: value })}
              />
              {value}
            </label>
          ))}
        </fieldset>
        <label htmlFor="task">Task</label>
        <div className="compose">
          <input
            id="task"
            maxLength={500}
            autoComplete="off"
            spellCheck={false}
            value={input}
            onChange={(event) => {
              if (running) dispatch({ type: "pause" });
              setInput(event.target.value);
            }}
          />
          <button type="submit" disabled={!input.trim()}>
            {active ? "Restart" : "Run"}
          </button>
        </div>
      </form>
      <section aria-label="Sample window">
        <div className="bar">
          Files <span aria-hidden="true">•••</span>
        </div>
        <div className={found ? "field found" : "field"}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6" strokeWidth="2" />
            <path d="M13 13L18 18" strokeWidth="2" />
          </svg>
          Search
        </div>
      </section>
      <div className="bar">
        <h2>Task log</h2>
        <output>{phase}</output>
      </div>
      <ol aria-live="polite" aria-label="Task log">
        {events.map(({ id, message }) => (
          <li key={id}>{message}</li>
        ))}
      </ol>
      <div className="controls">
        <button
          type="button"
          disabled={!active}
          onClick={() => dispatch({ type: running ? "pause" : "resume" })}
        >
          {phase === "Paused" ? "Resume" : "Pause"}
        </button>
        <button type="button" disabled={!active} onClick={() => dispatch({ type: "stop" })}>
          Stop
        </button>
      </div>
      <footer>Screen off · Microphone off · Mock model</footer>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(<Panel />);
