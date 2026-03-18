import * as assert from "node:assert/strict";
import { test } from "node:test";
import { isWikilink, parseWikilink } from "../src/wikilink";

test("isWikilink recognizes wikilink syntax", () => {
	assert.equal(isWikilink("[[Project]]"), true);
	assert.equal(isWikilink("Project"), false);
});

test("parseWikilink returns the file path and display text", () => {
	assert.deepEqual(parseWikilink("[[Active Projects/Mithril|Mithril]]"), {
		linktext: "Active Projects/Mithril",
		displayText: "Mithril",
	});
});

test("parseWikilink falls back to the link target when no alias is present", () => {
	assert.deepEqual(parseWikilink("[[Daedalus]]"), {
		linktext: "Daedalus",
		displayText: "Daedalus",
	});
});

test("parseWikilink returns null for malformed values", () => {
	assert.equal(parseWikilink("[[|Alias]]"), null);
	assert.equal(parseWikilink("Daedalus"), null);
});

