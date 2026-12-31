import { useEffect, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { demoLimits, simulatedWindow } from "./core/demo.ts";
import { Session } from "./core/session.ts";
import { initial, transition } from "./core/panel.ts";

const key = new URLSearchParams(location.search).get("key");

function Panel() {
  const [state, dispatch] = useReducer(transition, initial);
  const [input, setInput] = useState("Find the search box");
  const { phase, mode, generation, step, events } = state;
  const running = phase === "Running";
  const active = running || phase === "Paused";
  const found = step >= 2 && phase !== "Stopped";

  const [session] = useState(() => new Session());
  const [dirty, setDirty] = useState(false);
  useEffect(() => () => session.stop(), [session]);

  function launch(resume: boolean) {
    const next = generation + 1;
    const advance = (index: number) => dispatch({ type: "tick", generation: next, step: index });
    const ports = simulatedWindow(advance);
    const result = resume ? session.resume(ports) : session.submit(ports, demoLimits);
    dispatch(resume ? { type: "resume" } : { type: "submit", input });
    setDirty(false);
    void result.then((report) => {
      if (!report) return;
      if (report.reason === "complete") advance(2);
      else dispatch({ type: "stop" });
    });
  }

  function pause() {
    session.pause();
    dispatch({ type: "pause" });
  }

  function stop() {
    session.stop();
    setDirty(false);
    dispatch({ type: "stop" });
  }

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
          if (input.trim() && input.length <= 500) launch(false);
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
              if (active) {
                session.edit();
                setDirty(true);
                dispatch({ type: "pause" });
              }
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
      {dirty && <p>Submit your edit to restart the simulation.</p>}
      <div className="controls">
        <button
          type="button"
          disabled={!active || dirty}
          onClick={() => (running ? pause() : launch(true))}
        >
          {phase === "Paused" ? "Resume" : "Pause"}
        </button>
        <button type="button" disabled={!active} onClick={stop}>
          Stop
        </button>
      </div>
      <footer>
        Screen off · Microphone off · Mock model
        <br />
        Emergency exit: Ctrl+Alt+Shift+Esc
      </footer>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(<Panel />);
