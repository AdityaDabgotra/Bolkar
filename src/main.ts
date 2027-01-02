import { app, BrowserWindow, globalShortcut, protocol, session } from "electron";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { startWatchdog } from "../platform/windows/stop.ts";
import { shortcut } from "./core/panel.ts";

app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  { scheme: "bolkar", privileges: { standard: true, secure: true } },
]);
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());

let stopping = false;
let stage = "Electron initialization";
async function start() {
  await app.whenReady();
  if (process.platform !== "win32") throw new Error("Windows required");
  stage = "isolated session";
  const isolated = session.fromPartition("bolkar-demo");
  isolated.setPermissionCheckHandler(() => false);
  isolated.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  stage = "read bundled assets";
  const assets = new Map<string, { data: string; type: string }>();
  const [html, js, css] = await Promise.all([
    readFile(join(__dirname, "index.html"), "utf8"),
    readFile(join(__dirname, "panel.js"), "utf8"),
    readFile(join(__dirname, "panel.css"), "utf8"),
  ]);
  assets.set("bolkar://panel/panel.js", { data: js, type: "text/javascript" });
  assets.set("bolkar://panel/panel.css", { data: css, type: "text/css" });
  isolated.protocol.handle("bolkar", (request) => {
    const asset = assets.get(request.url);
    if (!asset || request.method !== "GET") return new Response(null, { status: 403 });
    return new Response(asset.data, {
      headers: {
        "Content-Type": `${asset.type}; charset=utf-8`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  });
  isolated.webRequest.onBeforeRequest((request, respond) => {
    respond({ cancel: request.method !== "GET" || !assets.has(request.url) });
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
  window.webContents.on("did-fail-load", (_event, code, _reason, _url, main) => {
    if (main) console.error(`Panel load rejected (${code}).`);
  });
  window.webContents.on("render-process-gone", (_event, details) => {
    console.error(`Panel renderer exited (${details.exitCode}).`);
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.on("will-attach-webview", (event) => event.preventDefault());
  // The hidden, empty window cannot run tasks. Do the synchronous construction
  // before the first heartbeat, then require the stop gate before any navigation.
  stage = "emergency shortcut registration";
  const close = await startWatchdog(() => {
    stopping = true;
    console.error(`Emergency stop during ${stage}.`);
    app.exit(23);
  });
  app.once("before-quit", close);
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
  const page = new URL("bolkar://panel/index.html");
  page.searchParams.set("key", registered ? key : "");
  assets.set(page.href, { data: html, type: "text/html" });
  stage = "isolated panel navigation";
  await window.loadURL(page.href);
  stage = "panel operation";
}

start().catch((error: unknown) => {
  if (stopping) return;
  const code = error instanceof Error && "errno" in error ? error.errno : undefined;
  const suffix = typeof code === "number" ? ` (${code})` : "";
  console.error(`Bolkar startup failed during ${stage}${suffix}.`);
  app.exit(1);
});
