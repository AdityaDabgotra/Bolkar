import { mockTask } from "../src/core/mock.mjs";

for await (const event of mockTask("find-search", new AbortController().signal)) {
  console.log(event.kind, event.message);
}
