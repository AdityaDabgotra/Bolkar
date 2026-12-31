import { copyFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/main.cjs",
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  external: ["electron"],
});
await build({
  entryPoints: ["src/panel.tsx"],
  outfile: "dist/panel.js",
  bundle: true,
  platform: "browser",
  target: "chrome140",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  minify: true,
});
await copyFile("src/index.html", "dist/index.html");
await copyFile("src/panel.css", "dist/panel.css");
