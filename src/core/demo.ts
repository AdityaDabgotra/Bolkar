import type { Limits, Ports } from "./loop.ts";

export const demoLimits: Limits = {
  steps: 20,
  milliseconds: 120000,
  tokens: 2000,
  cost: 0,
  reserve: { tokens: 100, cost: 0 },
};

function wait(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, 1300);
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export function simulatedWindow(advance: (step: number) => void): Ports {
  let revision = 0;
  return {
    async observe(signal) {
      await wait(signal);
      signal.throwIfAborted();
      if (revision === 0) advance(0);
      return { revision, targets: ["search"], complete: revision === 1 };
    },
    async plan(_observation, _reserve, signal) {
      await wait(signal);
      return { proposal: { action: "highlight", target: "search" } };
    },
    async authorize(view, action) {
      return view.revision === 0 && action.target === "search";
    },
    async act(_view, _action, signal) {
      signal.throwIfAborted();
      revision += 1;
      advance(1);
    },
    async verify(before, after) {
      return before.revision === 0 && after.revision === 1;
    },
  };
}
