import { type Limits, type Ports, type Report, runTask } from "./loop.ts";

type Budget = { remaining: Limits; deadline: number };

export class Session {
  private active?: AbortController;
  private budget: Budget | undefined;
  private queued: Promise<void> = Promise.resolve();
  private phase: "idle" | "running" | "paused" | "editing" = "idle";

  pause() {
    if (this.phase !== "running") return;
    this.phase = "paused";
    this.active?.abort();
  }

  edit() {
    if (this.phase === "idle") return;
    this.phase = "editing";
    this.active?.abort();
  }

  stop() {
    this.phase = "idle";
    this.budget = undefined;
    this.active?.abort();
  }

  submit(ports: Ports, limits: Limits) {
    this.stop();
    this.budget = {
      remaining: { ...limits, reserve: { ...limits.reserve } },
      deadline: performance.now() + limits.milliseconds,
    };
    return this.schedule(ports, this.budget);
  }

  resume(ports: Ports) {
    if (this.phase !== "paused" || !this.budget) return Promise.resolve(undefined);
    return this.schedule(ports, this.budget);
  }

  private schedule(ports: Ports, budget: Budget): Promise<Report | undefined> {
    const controller = new AbortController();
    this.active = controller;
    this.phase = "running";
    const run = this.queued.then(async () => {
      const { signal } = controller;
      if (signal.aborted) return;
      const { remaining, deadline } = budget;
      const milliseconds = Math.max(0, Math.floor(deadline - performance.now()));
      const result = await runTask(ports, { ...remaining, milliseconds }, signal);
      remaining.steps -= result.attempts;
      remaining.cost -= result.spent.cost;
      remaining.tokens -= result.spent.tokens;
      if (signal.aborted || this.active !== controller) return;
      this.phase = "idle";
      this.budget = undefined;
      return result;
    });
    this.queued = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
