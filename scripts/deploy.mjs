import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const distDir = path.join(rootDir, "dist");
const manifestPath = path.join(rootDir, "manifest.json");
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const pluginId = manifest.id;
const filesToCopy = ["main.js", "manifest.json", "styles.css", "versions.json"];

const inputPath = process.argv[2] ?? process.env.OBSIDIAN_VAULT_PATH;
if (!inputPath) {
  console.error("Usage: npm run deploy -- <vault-path-or-plugin-path>");
  console.error("Or set OBSIDIAN_VAULT_PATH to your Obsidian vault path.");
  process.exit(1);
}

const sourceMainPath = path.join(distDir, "main.js");
try {
  await fs.access(sourceMainPath);
} catch {
  console.error("Build output not found. Run `npm run build` first.");
  process.exit(1);
}

const resolvedInput = path.resolve(rootDir, inputPath);
const normalizedInput = path.normalize(resolvedInput);
const pathParts = normalizedInput.split(path.sep).filter(Boolean);
const isPluginDir =
  pathParts.at(-1)?.toLowerCase() === pluginId.toLowerCase() &&
  pathParts.at(-2)?.toLowerCase() === "plugins" &&
  pathParts.at(-3)?.toLowerCase() === ".obsidian";

const targetDir = isPluginDir
  ? normalizedInput
  : path.join(normalizedInput, ".obsidian", "plugins", pluginId);

await fs.mkdir(targetDir, { recursive: true });
for (const file of filesToCopy) {
  const sourcePath = path.join(distDir, file);
  try {
    await fs.copyFile(sourcePath, path.join(targetDir, file));
  } catch (error) {
    if (file === "versions.json") {
      continue;
    }
    throw error;
  }
}

console.log(`Plugin deployed to ${targetDir}`);
