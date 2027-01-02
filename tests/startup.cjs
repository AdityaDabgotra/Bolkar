const assert = require("node:assert/strict");
const { app } = require("electron");

// Simulate synchronous cold window construction, before any task can start.
// The existing freeze test independently stalls the live, loaded panel.
const timeout = setTimeout(() => app.exit(9), 15000);
app.once("browser-window-created", (_event, window) => {
  const view = window.webContents;
  assert.equal(window.isVisible(), false);
  assert.ok(["", "about:blank"].includes(view.getURL()));
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200);
  assert.equal(window.isVisible(), false);
  view.once("did-finish-load", () => {
    assert.equal(new URL(view.getURL()).protocol, "bolkar:");
    setTimeout(() => {
      clearTimeout(timeout);
      assert.equal(window.isVisible(), true);
      console.log("Cold panel startup passed");
      app.quit();
    }, 1200);
  });
});
require("../dist/main.cjs");
