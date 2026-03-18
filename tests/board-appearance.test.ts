import * as assert from "node:assert/strict";
import { test } from "node:test";
import {
	getCardLinkChipColor,
	getCardChipDisplayText,
	getPropertyLookupNames,
	matchesConfiguredPropertyName,
	resolveColumnIconName,
	shouldShowCardFieldLabels,
} from "../src/board-appearance";

test("resolveColumnIconName uses built-in workflow defaults", () => {
	assert.equal(
		resolveColumnIconName({
			displayText: "In Progress",
			plainValueText: "In Progress",
			rawValueText: "In Progress",
			isCompleted: false,
			overrides: {},
		}),
		"play",
	);
});

test("resolveColumnIconName honors explicit overrides", () => {
	assert.equal(
		resolveColumnIconName({
			displayText: "Waiting",
			plainValueText: "Waiting",
			rawValueText: "Waiting",
			isCompleted: false,
			overrides: { waiting: "hourglass" },
		}),
		"hourglass",
	);
});

test("resolveColumnIconName can suppress defaults with none", () => {
	assert.equal(
		resolveColumnIconName({
			displayText: "Done",
			plainValueText: "Done",
			rawValueText: "Done",
			isCompleted: true,
			overrides: { done: "none" },
		}),
		null,
	);
});

test("resolveColumnIconName falls back to a check icon for completed states", () => {
	assert.equal(
		resolveColumnIconName({
			displayText: "Archived elsewhere",
			plainValueText: "Archived elsewhere",
			rawValueText: "Archived elsewhere",
			isCompleted: true,
			overrides: {},
		}),
		"check",
	);
});

test("getPropertyLookupNames prioritizes the property name and normalizes values", () => {
	assert.deepEqual(getPropertyLookupNames("next steps", "Next Steps"), ["next steps"]);
	assert.deepEqual(getPropertyLookupNames("who", "Assignee"), ["who", "assignee"]);
});

test("matchesConfiguredPropertyName accepts either the raw property name or the display name", () => {
	assert.equal(matchesConfiguredPropertyName("who", "Assignee", ["assignee"]), true);
	assert.equal(matchesConfiguredPropertyName("project", "Project", ["who"]), false);
});

test("getCardLinkChipColor is stable for the same property key", () => {
	assert.equal(getCardLinkChipColor("project"), getCardLinkChipColor("project"));
	assert.match(getCardLinkChipColor("project"), /^hsl\(/);
});

test("getCardChipDisplayText abbreviates only in super compact mode", () => {
	assert.equal(getCardChipDisplayText("Mithril", "default"), "Mithril");
	assert.equal(getCardChipDisplayText("Mithril", "super-compact"), "M");
});

test("shouldShowCardFieldLabels hides labels only in super compact mode", () => {
	assert.equal(shouldShowCardFieldLabels("default"), true);
	assert.equal(shouldShowCardFieldLabels("compact"), true);
	assert.equal(shouldShowCardFieldLabels("super-compact"), false);
});
