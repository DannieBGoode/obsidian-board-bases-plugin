import esbuild from "esbuild";
import { builtinModules } from "node:module";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const banner =
  "/* eslint-disable */" +
  "if(typeof globalThis.window==='undefined'){globalThis.window=globalThis;}" +
  "if(typeof globalThis.document==='undefined'){globalThis.document={};}";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, "dist");
const staticFiles = ["manifest.json", "styles.css", "versions.json"];
const production = process.argv.includes("production");

const copyStaticFilesPlugin = {
  name: "copy-static-files",
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) {
        return;
      }

      await fs.mkdir(distDir, { recursive: true });
      await Promise.all(
        staticFiles.map((file) =>
          fs.copyFile(path.join(rootDir, file), path.join(distDir, file)),
        ),
      );
    });
  },
};

if (production) {
  await fs.rm(distDir, { recursive: true, force: true });
}
await fs.mkdir(distDir, { recursive: true });

const context = await esbuild.context({
  banner: {
    js: banner,
  },
  bundle: true,
  entryPoints: [path.join(rootDir, "src", "main.ts")],
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
    ...builtinModules,
  ],
  format: "cjs",
  logLevel: "info",
  outfile: path.join(distDir, "main.js"),
  platform: "browser",
  plugins: [copyStaticFilesPlugin],
  sourcemap: production ? false : "inline",
  target: "es2020",
  treeShaking: true,
});

if (production) {
  await context.rebuild();
  await context.dispose();
} else {
  await context.watch();
}
