import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";

const rootDir = process.cwd();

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

await run(process.execPath, [
	path.join(rootDir, "node_modules", "typescript", "lib", "tsc.js"),
	"--noEmit",
	"-p",
	"tsconfig.json",
]);
await run(process.execPath, [path.join(rootDir, "scripts", "run-tests.mjs")]);
