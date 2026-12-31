import type { Proposal } from "./model.ts";

export type Meter = { tokens: number; cost: number };
export type Limits = Meter & { steps: number; milliseconds: number; reserve: Meter };
export type Observation = { revision: number; targets: readonly string[]; complete: boolean };
export type Plan = { proposal: Proposal; actual?: Meter };
export type Ports = {
  observe(signal: AbortSignal): Promise<Observation>;
  plan(view: Observation, ceiling: Meter, signal: AbortSignal): Promise<Plan>;
  authorize(view: Observation, proposal: Proposal, signal: AbortSignal): Promise<boolean>;
  act(view: Observation, proposal: Proposal, signal: AbortSignal): Promise<void>;
  verify(
    before: Observation,
    after: Observation,
    proposal: Proposal,
    signal: AbortSignal,
  ): Promise<boolean>;
};

type Reason =
  | "complete"
  | "steps"
  | "time"
  | "tokens"
  | "cost"
  | "invalid"
  | "denied"
  | "unverified"
  | "aborted"
  | "failed";
export type Report = { reason: Reason; attempts: number; verified: number; spent: Meter };

function natural(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

function valid(meter: Meter) {
  return natural(meter.tokens) && natural(meter.cost);
}

function snapshot(value: Observation): Observation {
  if (!natural(value.revision) || typeof value.complete !== "boolean") throw new Error("view");
  return Object.freeze({ ...value, targets: Object.freeze([...value.targets]) });
}

export async function runTask(
  ports: Ports,
  limits: Limits,
  parent: AbortSignal,
  now: () => number = () => performance.now(),
): Promise<Report> {
  const { tokens, cost, steps, milliseconds } = limits;
  const reserve = Object.freeze({ ...limits.reserve });
  let attempts = 0;
  let verified = 0;
  const spent = { tokens: 0, cost: 0 };
  const report = (reason: Reason): Report => ({ reason, attempts, verified, spent: { ...spent } });
  if (
    !valid(limits) ||
    !valid(reserve) ||
    !reserve.tokens ||
    !natural(steps) ||
    !natural(milliseconds) ||
    milliseconds > 2147483647
  )
    return report("invalid");

  const deadline = now() + milliseconds;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), milliseconds);
  const signal = AbortSignal.any([parent, timeout.signal]);
  function check() {
    if (!(now() < deadline)) timeout.abort();
    signal.throwIfAborted();
  }

  async function invoke<T>(call: () => Promise<T>): Promise<T> {
    check();
    const cancelled = Promise.withResolvers<never>();
    const interrupt = () => cancelled.reject(signal.reason);
    signal.addEventListener("abort", interrupt, { once: true });
    try {
      const result = await Promise.race([
        cancelled.promise,
        Promise.resolve().then(() => {
          check();
          return call();
        }),
      ]);
      check();
      return result;
    } finally {
      signal.removeEventListener("abort", interrupt);
    }
  }

  try {
    let view = snapshot(await invoke(() => ports.observe(signal)));
    while (!view.complete) {
      check();
      if (attempts >= steps) return report("steps");
      if (reserve.tokens > tokens - spent.tokens) return report("tokens");
      if (reserve.cost > cost - spent.cost) return report("cost");
      attempts += 1;
      spent.tokens += reserve.tokens;
      spent.cost += reserve.cost;
      const plan = await invoke(() => ports.plan(view, reserve, signal));
      const { actual } = plan;
      if (actual !== undefined) {
        if (!valid(actual) || actual.tokens > reserve.tokens || actual.cost > reserve.cost) {
          return report("invalid");
        }
        spent.tokens -= reserve.tokens - actual.tokens;
        spent.cost -= reserve.cost - actual.cost;
      }
      const proposal = Object.freeze({ ...plan.proposal });
      if (proposal.action !== "highlight" || !view.targets.includes(proposal.target)) {
        return report("denied");
      }
      const allowed = await invoke(() => ports.authorize(view, proposal, signal));
      if (allowed !== true) return report("denied");
      await invoke(() => ports.act(view, proposal, signal));
      const fresh = snapshot(await invoke(() => ports.observe(signal)));
      if (fresh.revision <= view.revision) return report("unverified");
      const confirmed = await invoke(() => ports.verify(view, fresh, proposal, signal));
      if (confirmed !== true) return report("unverified");
      verified += 1;
      view = fresh;
    }
    return report("complete");
  } catch {
    if (parent.aborted) return report("aborted");
    if (timeout.signal.aborted) return report("time");
    return report("failed");
  } finally {
    clearTimeout(timer);
  }
}
