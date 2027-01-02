import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const denied = new Set([
  "child_process",
  "vm",
  "worker_threads",
  "net",
  "http",
  "https",
  "tls",
  "dgram",
]);
/** @type {string[]} */
const errors = [];
for (const name of await readdir("src", { recursive: true })) {
  if (!/\.[cm]?[jt]sx?$/.test(name)) continue;
  const file = join("src", name);
  const source = ts.createSourceFile(
    file,
    await readFile(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );

  /** @param {ts.Node} node */
  function check(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text.replace(/^node:/, "");
      if (denied.has(specifier) || (specifier === "electron" && name !== "main.ts")) {
        errors.push(`${file} imports ${specifier}`);
      }
    }
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const target = node.expression.getText(source);
      if (/(^|\.)(eval|Function|fetch|WebSocket|require|import|executeJavaScript)$/.test(target)) {
        errors.push(`${file} calls ${target}`);
      }
    }
    if (ts.isPropertyAssignment(node)) {
      const key = node.name.getText(source);
      const value = node.initializer.getText(source);
      if (["nodeIntegration", "webviewTag"].includes(key) && value !== "false") {
        errors.push(`${file} enables ${key}`);
      }
      if (["sandbox", "webSecurity", "contextIsolation"].includes(key) && value !== "true") {
        errors.push(`${file} fails to enforce ${key}`);
      }
    }
    ts.forEachChild(node, check);
  }
  check(source);
}
assert.deepEqual(errors, []);
const html = await readFile("src/index.html", "utf8");
for (const directive of ["default-src 'none'", "connect-src 'none'", "object-src 'none'"]) {
  assert.ok(html.includes(directive), directive);
}
console.log("Desktop source boundary checks passed");

const helper = await readFile("platform/windows/stop.ts", "utf8");
assert.equal(helper.match(/\bspawn\(/g)?.length, 1);
assert.ok(helper.includes('spawn(join(__dirname, "native", "Stop.exe"), [], {'));
assert.ok(helper.includes("shell: false"));
assert.doesNotMatch(helper, /\b(exec|execSync|execFile|eval|fork|spawnSync)\s*\(/);

const vault = await readFile("platform/windows/vault.ts", "utf8");
assert.equal(vault.match(/\bspawn\(/g)?.length, 1);
assert.ok(vault.includes('spawn(join(root, "Vault.exe"), [], {'));
assert.ok(vault.includes("shell: false"));
assert.doesNotMatch(vault, /\b(exec|execSync|execFile|eval|fork|spawnSync|console)\b/);
const providers = [
  "profile",
  "transport",
  "chat",
  "stream",
  "local",
  "adapter",
  "ollama",
  "anthropic",
  "gemini",
  "provider",
];
for (const module of providers) {
  const code = await readFile(`platform/providers/${module}.ts`, "utf8");
  assert.doesNotMatch(code, /\b(child_process|eval|console|electron|WebSocket|fetch)\b/);
}
for (const file of ["src/panel.tsx", "dist/panel.js"]) {
  assert.doesNotMatch(await readFile(file, "utf8"), /Vault\.exe|credentialScope|x-goog-api-key/);
}
console.log("Provider isolation checks passed");

const main = await readFile("src/main.ts", "utf8");
assert.ok(main.includes('isolated.protocol.handle("bolkar"'));
assert.ok(main.includes("assets.get(request.url)"));
assert.ok(main.includes("!assets.has(request.url)"));
assert.doesNotMatch(main, /bypassCSP|supportFetchAPI|allowServiceWorkers|loadFile\(/);

const construct = main.indexOf("new BrowserWindow(");
const arm = main.indexOf("await startWatchdog(");
assert.ok(construct >= 0 && arm > construct);
assert.match(main.slice(construct, arm), /show: false/);
for (const operation of ["window.show(", "globalShortcut.register(", "window.loadURL("]) {
  assert.ok(main.indexOf(operation) > arm, operation);
}
console.log("Startup ordering checks passed");

const lab = await readFile(".github/scripts/display-lab.ps1", "utf8");
assert.ok(lab.includes("629b51e9944762bae73948171c65d09a79595cf4c771a82ebc003fbba5b24f51"));
assert.match(lab, /Get-AuthenticodeSignature/);
assert.match(lab, /Microsoft Windows Hardware Compatibility Publisher/);
assert.doesNotMatch(lab, /certutil|Import-Certificate|bcdedit|deviceinstaller|Invoke-Expression/i);
for (const name of ["windows", "preview"]) {
  const ci = await readFile(`.github/workflows/${name}.yml`, "utf8");
  assert.match(ci, /--dual-input-tests/);
  assert.match(ci, /runs-on: windows-latest/);
}
console.log("Windows display lab checks passed");
