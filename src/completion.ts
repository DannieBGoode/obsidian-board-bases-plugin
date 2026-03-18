const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function getCompletedCutoffTimestamp(days: number, now = Date.now()): number {
	return now - Math.max(1, days) * DAY_IN_MS;
}

export function shouldHideCompletedCard(
	completedTimestamp: number | null,
	cutoffTimestamp: number,
): boolean {
	return completedTimestamp !== null && completedTimestamp <= cutoffTimestamp;
}

export function parseCompletionTimestampValue(value: unknown): number | null {
	if (typeof value === "number") {
		return Number.isFinite(value) ? value : null;
	}

	if (value instanceof Date) {
		const timestamp = value.getTime();
		return Number.isFinite(timestamp) ? timestamp : null;
	}

	if (typeof value !== "string") {
		return null;
	}

	const trimmedValue = value.trim();
	if (!trimmedValue) {
		return null;
	}

	const parsedTimestamp = Date.parse(trimmedValue);
	return Number.isFinite(parsedTimestamp) ? parsedTimestamp : null;
}

export function formatCompletedAgeSourceLabel(
	source: "file-mtime" | "property",
	propertyName: string,
): string {
	if (source === "property") {
		const trimmedPropertyName = propertyName.trim();
		return trimmedPropertyName ? trimmedPropertyName : "property";
	}

	return "modified time";
}
