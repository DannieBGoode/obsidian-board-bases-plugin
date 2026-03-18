import * as assert from "node:assert/strict";
import { test } from "node:test";
import { buildAvailableMarkdownPath, sanitizeNewCardBaseName } from "../src/note-path";

test("sanitizeNewCardBaseName removes invalid filename characters", () => {
	assert.equal(
		sanitizeNewCardBaseName(`  Mid:night/Glacier?Drop*  `),
		"Mid night Glacier Drop",
	);
	assert.equal(sanitizeNewCardBaseName(`   `), "Untitled");
});

test("buildAvailableMarkdownPath creates root notes without a leading slash", () => {
	assert.equal(buildAvailableMarkdownPath("Task A", null, () => false), "Task A.md");
});

test("buildAvailableMarkdownPath normalizes folders and appends duplicate suffixes", () => {
	const existingPaths = new Set(["ToDos Database/Task A.md"]);
	assert.equal(
		buildAvailableMarkdownPath("Task A", "ToDos Database/", (path) => existingPaths.has(path)),
		"ToDos Database/Task A 1.md",
	);
	assert.equal(
		buildAvailableMarkdownPath("Task B", "ToDos Database\\Active", () => false),
		"ToDos Database/Active/Task B.md",
	);
});
