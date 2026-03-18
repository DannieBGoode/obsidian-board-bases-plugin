import * as assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildQuickFilterOptions,
	getNextQuickFilterSelection,
	matchesQuickFilterSelection,
	normalizeQuickFilterSelection,
	resolveQuickFilterSelection,
} from "../src/quick-filters";

test("buildQuickFilterOptions counts each entry once per value", () => {
	assert.deepEqual(
		buildQuickFilterOptions([
			{ entryId: "a", storageKey: "text:mithril", label: "Mithril" },
			{ entryId: "a", storageKey: "text:mithril", label: "Mithril" },
			{ entryId: "b", storageKey: "text:leios", label: "Leios" },
			{ entryId: "c", storageKey: "text:mithril", label: "Mithril" },
		]),
		[
			{ storageKey: "text:leios", label: "Leios", count: 1 },
			{ storageKey: "text:mithril", label: "Mithril", count: 2 },
		],
	);
});

test("normalizeQuickFilterSelection keeps only available options", () => {
	const options = [
		{ storageKey: "text:mithril", label: "Mithril", count: 2 },
		{ storageKey: "text:leios", label: "Leios", count: 1 },
	];
	assert.equal(normalizeQuickFilterSelection("text:mithril", options), "text:mithril");
	assert.equal(normalizeQuickFilterSelection("text:unknown", options), null);
	assert.equal(normalizeQuickFilterSelection(null, options), null);
});

test("matchesQuickFilterSelection behaves like a single-select filter", () => {
	assert.equal(matchesQuickFilterSelection(["text:mithril"], null), true);
	assert.equal(matchesQuickFilterSelection(["text:mithril", "text:leios"], "text:leios"), true);
	assert.equal(matchesQuickFilterSelection(["text:mithril"], "text:leios"), false);
});

test("resolveQuickFilterSelection prefers the transient value and keeps it normalized", () => {
	const options = [
		{ storageKey: "text:mithril", label: "Mithril", count: 2 },
		{ storageKey: "text:leios", label: "Leios", count: 1 },
	];
	assert.equal(
		resolveQuickFilterSelection("text:leios", "text:mithril", options),
		"text:mithril",
	);
	assert.equal(
		resolveQuickFilterSelection("text:leios", "text:unknown", options),
		null,
	);
});

test("getNextQuickFilterSelection toggles the active chip off when clicked again", () => {
	assert.equal(getNextQuickFilterSelection(null, "text:mithril"), "text:mithril");
	assert.equal(getNextQuickFilterSelection("text:mithril", "text:mithril"), null);
	assert.equal(getNextQuickFilterSelection("text:mithril", "text:leios"), "text:leios");
});
