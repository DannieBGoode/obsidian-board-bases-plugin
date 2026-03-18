import * as assert from "node:assert/strict";
import { test } from "node:test";
import {
	DEFAULT_SETTINGS,
	formatColumnIconOverrides,
	normalizeDoneColumnValue,
	normalizeSettings,
	normalizePropertyName,
	parseColumnIconOverrides,
	parseDoneColumnValues,
	parsePropertyNames,
	sanitizeCardDisplayDensity,
	sanitizeCompletedCardAgeSource,
} from "../src/plugin-settings";

test("default settings stay backward compatible", () => {
	assert.deepEqual(DEFAULT_SETTINGS.doneColumnValues, ["Done", "Completed", "Closed"]);
	assert.equal(DEFAULT_SETTINGS.hideCompletedCards, false);
	assert.equal(DEFAULT_SETTINGS.hideCompletedAfterDays, 14);
	assert.equal(DEFAULT_SETTINGS.completedCardAgeSource, "file-mtime");
	assert.equal(DEFAULT_SETTINGS.completedCardAgeProperty, "");
	assert.equal(DEFAULT_SETTINGS.preserveColumnWidthInDenseModes, false);
	assert.deepEqual(DEFAULT_SETTINGS.columnIconOverrides, {});
	assert.deepEqual(DEFAULT_SETTINGS.linkChipProperties, []);
	assert.equal(DEFAULT_SETTINGS.cardDisplayDensity, "default");
});

test("parseDoneColumnValues trims and de-duplicates values", () => {
	assert.deepEqual(parseDoneColumnValues("Done, Completed\nDone\n Closed "), [
		"Done",
		"Completed",
		"Closed",
	]);
});

test("parsePropertyNames accepts both commas and new lines", () => {
	assert.deepEqual(parsePropertyNames("Project\nWho, Company"), [
		"Project",
		"Who",
		"Company",
	]);
});

test("parseColumnIconOverrides normalizes keys and ignores malformed rows", () => {
	assert.deepEqual(parseColumnIconOverrides("ToDo = list-todo\nWaiting: clock\ninvalid\nDone = none"), {
		todo: "list-todo",
		waiting: "clock",
		done: "none",
	});
});

test("formatColumnIconOverrides writes stable sorted output", () => {
	assert.equal(
		formatColumnIconOverrides({ waiting: "clock", todo: "list-todo" }),
		"todo = list-todo\nwaiting = clock",
	);
});

test("normalizers collapse whitespace and casing", () => {
	assert.equal(normalizeDoneColumnValue(" In   Progress "), "in progress");
	assert.equal(normalizePropertyName(" Next   Steps "), "next steps");
});

test("sanitizeCardDisplayDensity falls back to the default mode for unknown values", () => {
	assert.equal(sanitizeCardDisplayDensity("compact"), "compact");
	assert.equal(sanitizeCardDisplayDensity("dense"), "default");
});

test("sanitizeCompletedCardAgeSource falls back to modified time for unknown values", () => {
	assert.equal(sanitizeCompletedCardAgeSource("property"), "property");
	assert.equal(sanitizeCompletedCardAgeSource("mtime"), "file-mtime");
});

test("normalizeSettings clamps invalid persisted values", () => {
	const propertySettings = normalizeSettings({
		cardDisplayDensity: "super-compact" as const,
		completedCardAgeSource: "property" as const,
		completedCardAgeProperty: "Completed at",
		preserveColumnWidthInDenseModes: true,
	});
	assert.equal(propertySettings.cardDisplayDensity, "super-compact");
	assert.equal(propertySettings.completedCardAgeSource, "property");
	assert.equal(propertySettings.completedCardAgeProperty, "Completed at");
	assert.equal(propertySettings.preserveColumnWidthInDenseModes, true);

	const fallbackSettings = normalizeSettings({
		cardDisplayDensity: "dense" as never,
		completedCardAgeSource: "mtime" as never,
	});
	assert.equal(fallbackSettings.cardDisplayDensity, "default");
	assert.equal(fallbackSettings.completedCardAgeSource, "file-mtime");
	assert.equal(fallbackSettings.preserveColumnWidthInDenseModes, false);
});
