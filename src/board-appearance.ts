import {
	CardDisplayDensity,
	normalizeDoneColumnValue,
	normalizePropertyName,
} from "./plugin-settings";

const DEFAULT_COLUMN_ICON_NAMES: Record<string, string> = {
	backlog: "inbox",
	blocked: "alert-circle",
	closed: "archive",
	completed: "check",
	doing: "play",
	done: "check",
	"in progress": "play",
	"next up": "arrow-right",
	queued: "inbox",
	released: "rocket",
	review: "search",
	todo: "list-todo",
	"to do": "list-todo",
	waiting: "clock",
	"on hold": "pause",
};
const CARD_LINK_CHIP_HUES = [18, 36, 52, 86, 148, 192, 224, 342];

export interface ColumnIconResolutionOptions {
	displayText: string;
	plainValueText?: string | null;
	rawValueText?: string | null;
	isCompleted: boolean;
	overrides: Record<string, string>;
}

export function getPropertyLookupNames(propertyName: string, displayName: string): string[] {
	const names = new Set<string>();

	const normalizedPropertyName = normalizePropertyName(propertyName);
	if (normalizedPropertyName) {
		names.add(normalizedPropertyName);
	}

	const normalizedDisplayName = normalizePropertyName(displayName);
	if (normalizedDisplayName) {
		names.add(normalizedDisplayName);
	}

	return [...names];
}

export function matchesConfiguredPropertyName(
	propertyName: string,
	displayName: string,
	configuredNames: Iterable<string>,
): boolean {
	const normalizedConfiguredNames = new Set<string>();
	for (const configuredName of configuredNames) {
		if (!configuredName) {
			continue;
		}
		normalizedConfiguredNames.add(normalizePropertyName(configuredName));
	}

	return getPropertyLookupNames(propertyName, displayName).some((name) => {
		return normalizedConfiguredNames.has(name);
	});
}

export function resolveColumnIconName(
	options: ColumnIconResolutionOptions,
): string | null {
	const candidateNames = new Set<string>();

	const normalizedDisplayText = normalizeDoneColumnValue(options.displayText);
	if (normalizedDisplayText) {
		candidateNames.add(normalizedDisplayText);
	}

	const normalizedPlainValueText = normalizeDoneColumnValue(options.plainValueText ?? "");
	if (normalizedPlainValueText) {
		candidateNames.add(normalizedPlainValueText);
	}

	const normalizedRawValueText = normalizeDoneColumnValue(options.rawValueText ?? "");
	if (normalizedRawValueText) {
		candidateNames.add(normalizedRawValueText);
	}

	for (const candidateName of candidateNames) {
		const overrideName = options.overrides[candidateName]?.trim();
		if (!overrideName) {
			continue;
		}
		if (overrideName.toLocaleLowerCase() === "none") {
			return null;
		}
		return overrideName;
	}

	for (const candidateName of candidateNames) {
		const iconName = DEFAULT_COLUMN_ICON_NAMES[candidateName];
		if (iconName) {
			return iconName;
		}
	}

	return options.isCompleted ? "check" : null;
}

export function getCardLinkChipColor(propertyLookupKey: string): string {
	let hash = 0;
	for (const character of normalizePropertyName(propertyLookupKey)) {
		hash = (hash * 31 + character.charCodeAt(0)) % 2147483647;
	}
	const hue = CARD_LINK_CHIP_HUES[Math.abs(hash) % CARD_LINK_CHIP_HUES.length];
	return `hsl(${hue} 78% 64%)`;
}

export function getCardChipDisplayText(
	displayText: string,
	density: CardDisplayDensity,
): string {
	if (density !== "super-compact") {
		return displayText;
	}

	const firstCharacter = Array.from(displayText.trim())[0];
	return (firstCharacter ?? "?").toLocaleUpperCase();
}

export function shouldShowCardFieldLabels(density: CardDisplayDensity): boolean {
	return density !== "super-compact";
}

