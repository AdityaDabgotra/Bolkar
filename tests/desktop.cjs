const assert = require("node:assert/strict");
const { app, globalShortcut } = require("electron");

const timeout = setTimeout(() => app.exit(1), 30000);
app.once("browser-window-created", (_event, window) => {
  const view = window.webContents;
  view.once("did-finish-load", async () => {
    try {
      assert.equal(window.isAlwaysOnTop(), true);
      assert.equal(globalShortcut.isRegistered("Ctrl+Alt+K"), true);
      const original = view.getURL();
      assert.equal(original, "bolkar://panel/index.html?key=Ctrl%2BAlt%2BK");
      // Resource Timing can omit non-HTTP schemes. Verify the loaded document,
      // the stylesheet actually applied to it and the React mount independently.
      const { resources, applied, mounted } = await view.executeJavaScript(`({
        resources: [
          ...Array.from(document.scripts, script => script.src),
          ...Array.from(document.styleSheets, sheet => sheet.href)
        ],
        applied: getComputedStyle(document.body).backgroundColor,
        mounted: Boolean(document.querySelector("#root #task"))
      })`);
      assert.equal(applied, "rgb(17, 35, 34)");
      assert.equal(mounted, true);
      assert.ok(resources.includes("bolkar://panel/panel.js"));
      assert.ok(resources.includes("bolkar://panel/panel.css"));
      const result = await view.executeJavaScript(`(async () => {
        const wait = () => new Promise(resolve => setTimeout(resolve, 100));
        await wait();
        const task = document.querySelector("#task");
        task.focus();
        const keyboardFocus = document.activeElement === task;
        const phase = () => document.querySelector("output").textContent;
        const controls = document.querySelectorAll(".controls button");
        document.querySelector("form").requestSubmit();
        await wait();
        const states = [phase()];
        controls[0].click();
        await wait();
        states.push(phase());
        controls[0].click();
        await wait();
        states.push(phase());
        controls[1].click();
        await wait();
        states.push(phase());
        document.querySelector("form").requestSubmit();
        await wait();
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(task, "new request");
        task.dispatchEvent(new Event("input", { bubbles: true }));
        await wait();
        const edited = phase() === "Paused" && controls[0].disabled;
        document.querySelector("form").requestSubmit();
        await new Promise(resolve => setTimeout(resolve, 5000));
        const completed = phase() === "Complete" && document.querySelectorAll("li").length === 4;
        const isolated = typeof require === "undefined" && typeof process === "undefined"
          && typeof window.ipcRenderer === "undefined";
        const blocked = await fetch("https://example.invalid/").then(() => false, () => true);
        const popupDenied = window.open("https://example.invalid/") === null;
        location.href = "https://example.invalid/";
        return {states, edited, completed, isolated, blocked, keyboardFocus, popupDenied};
      })()`);
      assert.deepEqual(result.states, ["Running", "Paused", "Running", "Stopped"]);
      assert.ok(result.edited && result.completed);
      assert.ok(result.isolated && result.keyboardFocus && result.blocked && result.popupDenied);
      setTimeout(() => {
        clearTimeout(timeout);
        const safe = original === view.getURL();
        if (safe) console.log("Electron panel smoke passed");
        app.exit(safe ? 0 : 1);
      }, 350);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
  });
});
require("../dist/main.cjs");
