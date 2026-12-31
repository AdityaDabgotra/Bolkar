/**
 * The only input is a bundled demo identifier. No free-form task reaches the OS.
 * @param {unknown} task
 * @param {AbortSignal} signal
 */
export async function* mockTask(task, signal) {
  signal.throwIfAborted();
  if (task !== "find-search") {
    throw new TypeError("Unknown demo");
  }
  const events = /** @type {const} */ ([
    { kind: "observe", message: "Read the sample window" },
    { kind: "guide", message: "Highlight the search field", target: "search" },
    { kind: "finish", message: "Found Search in the sample window" },
  ]);
  for (const event of events) {
    signal.throwIfAborted();
    yield event;
  }
}
