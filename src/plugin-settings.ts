export type CardDisplayDensity = "default" | "compact" | "super-compact";
export type CompletedCardAgeSource = "file-mtime" | "property";

export interface BasesBoardViewSettings {
	doneColumnValues: string[];
	hideCompletedCards: boolean;
	hideCompletedAfterDays: number;
	completedCardAgeSource: CompletedCardAgeSource;
	completedCardAgeProperty: string;
	preserveColumnWidthInDenseModes: boolean;
	columnIconOverrides: Record<string, string>;
	linkChipProperties: string[];
	cardDisplayDensity: CardDisplayDensity;
	columnWidthPx: number;
}

export const DEFAULT_SETTINGS: BasesBoardViewSettings = {
	doneColumnValues: ["Done", "Completed", "Closed"],
	hideCompletedCards: false,
	hideCompletedAfterDays: 14,
	completedCardAgeSource: "file-mtime",
	completedCardAgeProperty: "",
	preserveColumnWidthInDenseModes: false,
	columnIconOverrides: {},
	linkChipProperties: [],
	cardDisplayDensity: "default",
	columnWidthPx: 330,
};

const CARD_DISPLAY_DENSITIES = new Set<CardDisplayDensity>([
	"default",
	"compact",
	"super-compact",
]);
const COMPLETED_CARD_AGE_SOURCES = new Set<CompletedCardAgeSource>([
	"file-mtime",
	"property",
]);

function normalizeSettingValue(value: string): string {
	return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function parseSettingList(input: string): string[] {
	const uniqueValues = new Set<string>();
	for (const rawPart of input.split(/[\n,]/)) {
		const trimmedValue = rawPart.trim();
		if (!trimmedValue) {
			continue;
		}
		uniqueValues.add(trimmedValue);
	}
	return [...uniqueValues];
}

export function normalizeDoneColumnValue(value: string): string {
	return normalizeSettingValue(value);
}

export function normalizePropertyName(value: string): string {
	return normalizeSettingValue(value);
}

export function sanitizeCardDisplayDensity(value: unknown): CardDisplayDensity {
	return typeof value === "string" && CARD_DISPLAY_DENSITIES.has(value as CardDisplayDensity)
		? (value as CardDisplayDensity)
		: DEFAULT_SETTINGS.cardDisplayDensity;
}

export function sanitizeCompletedCardAgeSource(value: unknown): CompletedCardAgeSource {
	return typeof value === "string" && COMPLETED_CARD_AGE_SOURCES.has(value as CompletedCardAgeSource)
		? (value as CompletedCardAgeSource)
		: DEFAULT_SETTINGS.completedCardAgeSource;
}

export function normalizeSettings(
	value: Partial<BasesBoardViewSettings> | null | undefined,
): BasesBoardViewSettings {
	const candidate = value ?? {};
	return {
		doneColumnValues: Array.isArray(candidate.doneColumnValues)
			? candidate.doneColumnValues.filter((entry): entry is string => typeof entry === "string")
			: DEFAULT_SETTINGS.doneColumnValues,
		hideCompletedCards:
			typeof candidate.hideCompletedCards === "boolean"
				? candidate.hideCompletedCards
				: DEFAULT_SETTINGS.hideCompletedCards,
		hideCompletedAfterDays:
			typeof candidate.hideCompletedAfterDays === "number" && Number.isFinite(candidate.hideCompletedAfterDays)
				? Math.max(1, Math.floor(candidate.hideCompletedAfterDays))
				: DEFAULT_SETTINGS.hideCompletedAfterDays,
		completedCardAgeSource: sanitizeCompletedCardAgeSource(candidate.completedCardAgeSource),
		completedCardAgeProperty:
			typeof candidate.completedCardAgeProperty === "string"
				? candidate.completedCardAgeProperty.trim()
				: DEFAULT_SETTINGS.completedCardAgeProperty,
		preserveColumnWidthInDenseModes:
			typeof candidate.preserveColumnWidthInDenseModes === "boolean"
				? candidate.preserveColumnWidthInDenseModes
				: DEFAULT_SETTINGS.preserveColumnWidthInDenseModes,
		columnIconOverrides:
			candidate.columnIconOverrides && typeof candidate.columnIconOverrides === "object"
				? Object.fromEntries(
					Object.entries(candidate.columnIconOverrides).filter((entry): entry is [string, string] => {
						return typeof entry[0] === "string" && typeof entry[1] === "string";
					}),
				)
				: DEFAULT_SETTINGS.columnIconOverrides,
		linkChipProperties: Array.isArray(candidate.linkChipProperties)
			? candidate.linkChipProperties.filter((entry): entry is string => typeof entry === "string")
			: DEFAULT_SETTINGS.linkChipProperties,
		cardDisplayDensity: sanitizeCardDisplayDensity(candidate.cardDisplayDensity),
		columnWidthPx:
			typeof candidate.columnWidthPx === "number" && Number.isFinite(candidate.columnWidthPx)
				? Math.max(180, Math.min(600, Math.round(candidate.columnWidthPx)))
				: DEFAULT_SETTINGS.columnWidthPx,
	};
}

export function parseDoneColumnValues(input: string): string[] {
	return parseSettingList(input);
}

export function parsePropertyNames(input: string): string[] {
	return parseSettingList(input);
}

export function parseColumnIconOverrides(input: string): Record<string, string> {
	const overrides: Record<string, string> = {};
	for (const rawLine of input.split(/\n/)) {
		const trimmedLine = rawLine.trim();
		if (!trimmedLine) {
			continue;
		}

		const separatorIndex = trimmedLine.search(/\s*[:=]\s*/);
		if (separatorIndex < 0) {
			continue;
		}

		const key = normalizeDoneColumnValue(trimmedLine.slice(0, separatorIndex));
		const value = trimmedLine.slice(separatorIndex + 1).replace(/^[:=]\s*/, "").trim();
		if (!key || !value) {
			continue;
		}

		overrides[key] = value;
	}
	return overrides;
}

export function formatColumnIconOverrides(overrides: Record<string, string>): string {
	return Object.entries(overrides)
		.sort(([left], [right]) => left.localeCompare(right))
		.map(([key, value]) => `${key} = ${value}`)
		.join("\n");
}
