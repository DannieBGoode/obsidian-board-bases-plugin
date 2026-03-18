import * as assert from "node:assert/strict";
import { test } from "node:test";
import {
	extractFrontmatterPrefillAssignments,
	extractNewFileFolderPath,
	inferSharedFolderPath,
} from "../src/filter-prefill";

test("extractFrontmatterPrefillAssignments parses simple equality filters", () => {
	assert.deepEqual(
		extractFrontmatterPrefillAssignments(`status == "ToDo"`),
		{ status: "ToDo" },
	);
});

test("extractFrontmatterPrefillAssignments supports note-style property references", () => {
	assert.deepEqual(
		extractFrontmatterPrefillAssignments(`note["Project"] = "[[Daedalus]]"`),
		{ Project: "[[Daedalus]]" },
	);
});

test("extractFrontmatterPrefillAssignments supports contains-style list filters", () => {
	assert.deepEqual(
		extractFrontmatterPrefillAssignments(`contains(prop("Who"), "[[Amani]]")`),
		{ Who: "[[Amani]]" },
	);
});

test("extractFrontmatterPrefillAssignments flattens nested and filters", () => {
	assert.deepEqual(
		extractFrontmatterPrefillAssignments({
			and: [
				`status == "Waiting"`,
				{
					and: [`Done = false`, `priority = 2`],
				},
			],
		}),
		{
			status: "Waiting",
			Done: false,
			priority: 2,
		},
	);
});

test("extractFrontmatterPrefillAssignments ignores unsupported filter shapes", () => {
	assert.deepEqual(
		extractFrontmatterPrefillAssignments({
			or: [`status == "Waiting"`, `status == "Done"`],
		}),
		{},
	);
	assert.deepEqual(extractFrontmatterPrefillAssignments(`status != "Done"`), {});
});

test("extractNewFileFolderPath supports file.path contains filters", () => {
	assert.equal(
		extractNewFileFolderPath(`file.path.contains("ToDos Database/")`),
		"ToDos Database",
	);
	assert.equal(
		extractNewFileFolderPath(`contains(file.path, "Projects/Active/")`),
		"Projects/Active",
	);
});

test("extractNewFileFolderPath supports nested and filters and keeps the most specific folder", () => {
	assert.equal(
		extractNewFileFolderPath({
			and: [
				`file.path.contains("ToDos Database/")`,
				`file.path.contains("ToDos Database/Active/")`,
			],
		}),
		"ToDos Database/Active",
	);
});

test("extractNewFileFolderPath ignores vague file.path filters without folder context", () => {
	assert.equal(extractNewFileFolderPath(`file.path.contains("todo")`), null);
});

test("inferSharedFolderPath returns the common parent folder for a scoped dataset", () => {
	assert.equal(
		inferSharedFolderPath([
			"ToDos Database/Task A.md",
			"ToDos Database/Task B.md",
			"ToDos Database/Active/Task C.md",
		]),
		"ToDos Database",
	);
});

test("inferSharedFolderPath can return a nested shared folder when all entries live there", () => {
	assert.equal(
		inferSharedFolderPath([
			"ToDos Database/Active/Task A.md",
			"ToDos Database/Active/Task B.md",
		]),
		"ToDos Database/Active",
	);
});

test("inferSharedFolderPath returns null when the dataset is not folder-scoped", () => {
	assert.equal(
		inferSharedFolderPath([
			"Task A.md",
			"ToDos Database/Task B.md",
		]),
		null,
	);
});

