import * as assert from "node:assert/strict";
import { test } from "node:test";
import {
	formatCompletedAgeSourceLabel,
	getCompletedCutoffTimestamp,
	parseCompletionTimestampValue,
	shouldHideCompletedCard,
} from "../src/completion";

test("getCompletedCutoffTimestamp subtracts whole days from now", () => {
	assert.equal(
		getCompletedCutoffTimestamp(14, 20 * 24 * 60 * 60 * 1000),
		6 * 24 * 60 * 60 * 1000,
	);
});

test("getCompletedCutoffTimestamp clamps values below one day", () => {
	assert.equal(
		getCompletedCutoffTimestamp(0, 20 * 24 * 60 * 60 * 1000),
		19 * 24 * 60 * 60 * 1000,
	);
});

test("shouldHideCompletedCard only hides timestamps older than or equal to the cutoff", () => {
	assert.equal(shouldHideCompletedCard(100, 200), true);
	assert.equal(shouldHideCompletedCard(200, 200), true);
	assert.equal(shouldHideCompletedCard(300, 200), false);
	assert.equal(shouldHideCompletedCard(null, 200), false);
});

test("parseCompletionTimestampValue accepts numbers and iso strings", () => {
	assert.equal(parseCompletionTimestampValue(12345), 12345);
	assert.equal(parseCompletionTimestampValue("2026-03-18T12:30:00Z"), Date.parse("2026-03-18T12:30:00Z"));
	assert.equal(parseCompletionTimestampValue("not-a-date"), null);
});

test("formatCompletedAgeSourceLabel describes the configured source", () => {
	assert.equal(formatCompletedAgeSourceLabel("file-mtime", "Completed at"), "modified time");
	assert.equal(formatCompletedAgeSourceLabel("property", "Completed at"), "Completed at");
	assert.equal(formatCompletedAgeSourceLabel("property", ""), "property");
});
