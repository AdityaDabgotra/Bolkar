const { app } = require("electron");

setTimeout(() => app.exit(9), 15000);
app.once("browser-window-created", (_event, window) => {
  window.webContents.once("did-finish-load", () => {
    console.log("Blocking Electron event loop for the watchdog test");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  });
});
require("../dist/main.cjs");
