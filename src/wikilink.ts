const WIKILINK_PATTERN = /^\[\[([\s\S]+)\]\]$/;

export interface ParsedWikilink {
	linktext: string;
	displayText: string;
}

export function isWikilink(rawValue: string): boolean {
	return WIKILINK_PATTERN.test(rawValue.trim());
}

export function parseWikilink(rawLinkText: string): ParsedWikilink | null {
	const match = rawLinkText.trim().match(WIKILINK_PATTERN);
	if (!match) {
		return null;
	}

	const content = match[1].trim();
	const separatorIndex = content.indexOf("|");
	const linktext = (separatorIndex >= 0 ? content.slice(0, separatorIndex) : content).trim();
	const displayText = (
		separatorIndex >= 0 ? content.slice(separatorIndex + 1) : content
	).trim();
	if (!linktext) {
		return null;
	}

	return {
		linktext,
		displayText: displayText || linktext,
	};
}
