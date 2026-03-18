export type QuickFilterCandidate = {
	entryId: string;
	storageKey: string;
	label: string;
};

export type QuickFilterOption = {
	storageKey: string;
	label: string;
	count: number;
};

export function buildQuickFilterOptions(
	candidates: QuickFilterCandidate[],
): QuickFilterOption[] {
	const optionsByKey = new Map<string, QuickFilterOption & { entryIds: Set<string> }>();
	for (const candidate of candidates) {
		const label = candidate.label.trim();
		const storageKey = candidate.storageKey.trim();
		if (!label || !storageKey) {
			continue;
		}

		const existingOption = optionsByKey.get(storageKey);
		if (existingOption) {
			existingOption.entryIds.add(candidate.entryId);
			existingOption.count = existingOption.entryIds.size;
			continue;
		}

		optionsByKey.set(storageKey, {
			storageKey,
			label,
			count: 1,
			entryIds: new Set([candidate.entryId]),
		});
	}

	return [...optionsByKey.values()]
		.map(({ entryIds: _entryIds, ...option }) => option)
		.sort((left, right) => left.label.localeCompare(right.label) || left.storageKey.localeCompare(right.storageKey));
}

export function normalizeQuickFilterSelection(
	selectedStorageKey: unknown,
	options: QuickFilterOption[],
): string | null {
	if (typeof selectedStorageKey !== "string" || !selectedStorageKey.trim()) {
		return null;
	}

	const trimmedStorageKey = selectedStorageKey.trim();
	return options.some((option) => option.storageKey === trimmedStorageKey)
		? trimmedStorageKey
		: null;
}

export function matchesQuickFilterSelection(
	candidateStorageKeys: string[],
	selectedStorageKey: string | null,
): boolean {
	return !selectedStorageKey || candidateStorageKeys.includes(selectedStorageKey);
}

export function resolveQuickFilterSelection(
	configuredSelection: unknown,
	transientSelection: string | null | undefined,
	options: QuickFilterOption[],
): string | null {
	return normalizeQuickFilterSelection(
		transientSelection !== undefined ? transientSelection : configuredSelection,
		options,
	);
}

export function getNextQuickFilterSelection(
	currentSelection: string | null,
	clickedSelection: string | null,
): string | null {
	return currentSelection === clickedSelection ? null : clickedSelection;
}
