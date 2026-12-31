import { useState } from "react";
import { createRoot } from "react-dom/client";
import { mockTask } from "./core/mock.mjs";

function Panel() {
  const [steps, setSteps] = useState<string[]>([]);
  const [found, setFound] = useState(false);
  const [running, setRunning] = useState(false);

  async function runDemo() {
    setRunning(true);
    setSteps([]);
    setFound(false);
    try {
      const signal = new AbortController().signal;
      for await (const step of mockTask("find-search", signal)) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        setSteps((current) => [...current, step.message]);
        if (step.kind === "guide") setFound(step.target === "search");
      }
    } catch {
      setFound(false);
      setSteps(["Demo interrupted"]);
    } finally {
      setRunning(false);
    }
  }

  return (
    <main>
      <header>
        <strong>
          <span aria-hidden="true">◍</span> Bolkar
        </strong>
        <small>Local demo</small>
      </header>
      <h1>Find the search box</h1>
      <p>Try a guided task in a sample window. Your desktop stays private.</p>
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
      <button type="button" disabled={running} onClick={runDemo}>
        {running ? "Finding Search…" : found ? "Run again" : "Run demo"}
      </button>
      <h2>Task log</h2>
      <ol aria-live="polite">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <footer>Screen off · Microphone off · Mock model</footer>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(<Panel />);
