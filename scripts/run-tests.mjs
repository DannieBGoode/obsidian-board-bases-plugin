import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";

const rootDir = process.cwd();
const buildDir = path.join(rootDir, ".test-build");

async function run(command, args) {
	await new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			cwd: rootDir,
			stdio: "inherit",
			shell: false,
		});

		child.on("exit", (code) => {
			if (code === 0) {
				resolve();
				return;
			}
			reject(new Error(`Command failed: ${command} ${args.join(" ")}`));
		});
		child.on("error", reject);
	});
}

async function collectTestFiles(dirPath) {
	const entries = await fs.readdir(dirPath, { withFileTypes: true });
	const files = await Promise.all(
		entries.map(async (entry) => {
			const entryPath = path.join(dirPath, entry.name);
			if (entry.isDirectory()) {
				return collectTestFiles(entryPath);
			}
			return entry.name.endsWith(".test.js") ? [entryPath] : [];
		}),
	);

	return files.flat().sort((left, right) => left.localeCompare(right));
}

await fs.rm(buildDir, { recursive: true, force: true });
await run(process.execPath, [
	path.join(rootDir, "node_modules", "typescript", "lib", "tsc.js"),
	"-p",
	"tsconfig.test.json",
]);
const testFiles = await collectTestFiles(path.join(buildDir, "tests"));
if (testFiles.length === 0) {
	throw new Error("No compiled test files were found.");
}
await run(process.execPath, ["--test", "--test-concurrency=1", "--experimental-test-isolation=none", ...testFiles]);

