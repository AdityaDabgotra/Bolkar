import { app, BrowserWindow, globalShortcut, session } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startWatchdog } from "../platform/windows/stop.ts";
import { shortcut } from "./core/panel.ts";

app.enableSandbox();
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());

let stage = "Electron initialization";
async function start() {
  await app.whenReady();
  if (process.platform !== "win32") throw new Error("Windows required");
  stage = "emergency shortcut registration";
  const close = await startWatchdog(() => app.exit(23));
  app.once("before-quit", close);
  stage = "isolated session";
  const isolated = session.fromPartition("bolkar-demo");
  isolated.setPermissionCheckHandler(() => false);
  isolated.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  const urls = new Set(
    ["index.html", "panel.js", "panel.css"].map(
      (asset) => pathToFileURL(join(__dirname, asset)).href,
    ),
  );
  isolated.webRequest.onBeforeRequest((request, respond) => {
    const url = new URL(request.url);
    url.search = "";
    url.hash = "";
    respond({ cancel: !urls.has(url.href) });
  });

  stage = "panel creation";
  const window = new BrowserWindow({
    width: 490,
    height: 800,
    minWidth: 400,
    minHeight: 500,
    title: "Bolkar",
    alwaysOnTop: true,
    backgroundColor: "#112322",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      session: isolated,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.on("will-attach-webview", (event) => event.preventDefault());
  window.once("ready-to-show", () => window.show());
  stage = "panel shortcut registration";
  const key = shortcut(process.argv);
  const registered = globalShortcut.register(key, () => {
    if (window.isVisible() && !window.isMinimized()) {
      window.hide();
    } else {
      window.show();
      window.focus();
    }
  });
  stage = "local resources";
  await window.loadFile(join(__dirname, "index.html"), { query: { key: registered ? key : "" } });
}

start().catch(() => {
  console.error(`Bolkar startup failed during ${stage}.`);
  app.exit(1);
});
