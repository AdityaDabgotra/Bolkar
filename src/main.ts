import { app, BrowserWindow, session } from "electron";
import { join } from "node:path";

app.enableSandbox();
app.on("window-all-closed", () => app.quit());

async function start() {
  await app.whenReady();
  const isolated = session.fromPartition("bolkar-demo");
  isolated.setPermissionCheckHandler(() => false);
  isolated.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  isolated.webRequest.onBeforeRequest((request, respond) => {
    respond({ cancel: !request.url.startsWith("file:") });
  });

  const window = new BrowserWindow({
    width: 500,
    height: 670,
    minWidth: 420,
    minHeight: 580,
    title: "Bolkar",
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
  await window.loadFile(join(__dirname, "index.html"));
}

start().catch(() => {
  console.error("Bolkar could not load the local demo.");
  app.exit(1);
});
