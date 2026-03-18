export type FrontmatterPrefillAssignments = Record<string, unknown>;

type EqualityParseResult = {
	propertyName: string;
	value: unknown;
};

type FileLocationReference = "file-path" | "file-folder";

const PROPERTY_REFERENCE_PATTERNS = [
	/^prop(?:erty)?\(\s*(['"])(.+?)\1\s*\)$/i,
	/^note\[\s*(['"])(.+?)\1\s*\]$/i,
	/^note\.([A-Za-z_][\w-]*)$/i,
	/^([A-Za-z_][\w-]*)$/,
];
const FILE_PATH_REFERENCE_PATTERNS = [/^file\.path$/i, /^note\.file\.path$/i, /^note\.path$/i];
const FILE_FOLDER_REFERENCE_PATTERNS = [/^file\.folder$/i, /^note\.file\.folder$/i];

export function extractFrontmatterPrefillAssignments(
	filter: unknown,
): FrontmatterPrefillAssignments {
	const assignments = new Map<string, unknown>();
	collectAssignments(filter, assignments);
	return Object.fromEntries(assignments);
}

export function extractNewFileFolderPath(filter: unknown): string | null {
	const folderCandidates: string[] = [];
	collectFolderCandidates(filter, folderCandidates);
	if (folderCandidates.length === 0) {
		return null;
	}

	folderCandidates.sort((left, right) => right.length - left.length || left.localeCompare(right));
	return folderCandidates[0] ?? null;
}

export function inferSharedFolderPath(filePaths: string[]): string | null {
	const normalizedFolders = filePaths
		.map((filePath) => filePath.trim().replace(/\\/g, "/"))
		.filter(Boolean)
		.map((filePath) => filePath.replace(/^\/+|\/+$/g, ""))
		.map((filePath) => filePath.split("/").filter(Boolean).slice(0, -1));
	if (normalizedFolders.length === 0 || normalizedFolders.some((segments) => segments.length === 0)) {
		return null;
	}

	const sharedSegments = [...normalizedFolders[0]];
	for (let index = 0; index < sharedSegments.length; index += 1) {
		const segment = sharedSegments[index];
		if (normalizedFolders.every((segments) => segments[index] === segment)) {
			continue;
		}
		sharedSegments.length = index;
		break;
	}

	return sharedSegments.length > 0 ? sharedSegments.join("/") : null;
}

function collectAssignments(filter: unknown, assignments: Map<string, unknown>): void {
	if (!filter) {
		return;
	}

	if (typeof filter === "string") {
		const parsedEquality = parseEqualityFilter(filter);
		if (parsedEquality) {
			assignments.set(parsedEquality.propertyName, parsedEquality.value);
		}
		return;
	}

	if (typeof filter !== "object" || Array.isArray(filter)) {
		return;
	}

	const record = filter as Record<string, unknown>;
	if (Array.isArray(record.and)) {
		for (const child of record.and) {
			collectAssignments(child, assignments);
		}
	}
}

function collectFolderCandidates(filter: unknown, folderCandidates: string[]): void {
	if (!filter) {
		return;
	}

	if (typeof filter === "string") {
		const folderPath = parseFolderConstraint(filter);
		if (folderPath) {
			folderCandidates.push(folderPath);
		}
		return;
	}

	if (typeof filter !== "object" || Array.isArray(filter)) {
		return;
	}

	const record = filter as Record<string, unknown>;
	if (Array.isArray(record.and)) {
		for (const child of record.and) {
			collectFolderCandidates(child, folderCandidates);
		}
	}
}

function parseEqualityFilter(filter: string): EqualityParseResult | null {
	const trimmedFilter = filter.trim();
	if (!trimmedFilter) {
		return null;
	}

	const equalityMatch = trimmedFilter.match(/^\s*(.+?)\s*(===|==|=)\s*(.+)\s*$/);
	if (equalityMatch) {
		return parsePropertyLiteralPair(equalityMatch[1], equalityMatch[3]);
	}

	const containsMatch = trimmedFilter.match(
		/^\s*(?:contains|includes)\(\s*(.+?)\s*,\s*(.+?)\s*\)\s*$/i,
	);
	if (containsMatch) {
		return parsePropertyLiteralPair(containsMatch[1], containsMatch[2]);
	}

	return null;
}

function parseFolderConstraint(filter: string): string | null {
	const trimmedFilter = filter.trim();
	if (!trimmedFilter) {
		return null;
	}

	const methodContainsMatch = trimmedFilter.match(/^\s*(.+?)\.contains\(\s*(.+?)\s*\)\s*$/i);
	if (methodContainsMatch) {
		return parseFolderConstraintPair(methodContainsMatch[1], methodContainsMatch[2], "contains");
	}

	const containsMatch = trimmedFilter.match(
		/^\s*(?:contains|includes)\(\s*(.+?)\s*,\s*(.+?)\s*\)\s*$/i,
	);
	if (containsMatch) {
		return parseFolderConstraintPair(containsMatch[1], containsMatch[2], "contains");
	}

	const equalityMatch = trimmedFilter.match(/^\s*(.+?)\s*(===|==|=)\s*(.+)\s*$/);
	if (equalityMatch) {
		return parseFolderConstraintPair(equalityMatch[1], equalityMatch[3], "equals");
	}

	return null;
}

function parsePropertyLiteralPair(
	leftExpression: string,
	rightExpression: string,
): EqualityParseResult | null {
	const leftProperty = parsePropertyReference(leftExpression);
	const rightLiteral = parseLiteralValue(rightExpression);
	if (leftProperty && rightLiteral !== undefined) {
		return {
			propertyName: leftProperty,
			value: rightLiteral,
		};
	}

	const rightProperty = parsePropertyReference(rightExpression);
	const leftLiteral = parseLiteralValue(leftExpression);
	if (rightProperty && leftLiteral !== undefined) {
		return {
			propertyName: rightProperty,
			value: leftLiteral,
		};
	}

	return null;
}

function parseFolderConstraintPair(
	leftExpression: string,
	rightExpression: string,
	mode: "contains" | "equals",
): string | null {
	const leftReference = parseFileLocationReference(leftExpression);
	const rightLiteral = parseLiteralValue(rightExpression);
	if (leftReference && typeof rightLiteral === "string") {
		return normalizeFolderConstraint(leftReference, rightLiteral, mode);
	}

	const rightReference = parseFileLocationReference(rightExpression);
	const leftLiteral = parseLiteralValue(leftExpression);
	if (rightReference && typeof leftLiteral === "string") {
		return normalizeFolderConstraint(rightReference, leftLiteral, mode);
	}

	return null;
}

function parsePropertyReference(expression: string): string | null {
	const trimmedExpression = expression.trim();
	if (!trimmedExpression) {
		return null;
	}

	for (const pattern of PROPERTY_REFERENCE_PATTERNS) {
		const match = trimmedExpression.match(pattern);
		if (!match) {
			continue;
		}

		const propertyName = (match[2] ?? match[1] ?? "").trim();
		return propertyName || null;
	}

	return null;
}

function parseFileLocationReference(expression: string): FileLocationReference | null {
	const trimmedExpression = expression.trim();
	if (!trimmedExpression) {
		return null;
	}

	if (FILE_PATH_REFERENCE_PATTERNS.some((pattern) => pattern.test(trimmedExpression))) {
		return "file-path";
	}
	if (FILE_FOLDER_REFERENCE_PATTERNS.some((pattern) => pattern.test(trimmedExpression))) {
		return "file-folder";
	}
	return null;
}

function normalizeFolderConstraint(
	reference: FileLocationReference,
	rawValue: string,
	mode: "contains" | "equals",
): string | null {
	const normalizedValue = rawValue.trim().replace(/\\/g, "/");
	if (!normalizedValue) {
		return null;
	}

	if (reference === "file-folder") {
		return stripSlashes(normalizedValue);
	}

	if (!normalizedValue.includes("/")) {
		return null;
	}

	if (mode === "contains") {
		return stripSlashes(normalizedValue);
	}

	if (/\.md$/i.test(normalizedValue)) {
		return stripSlashes(normalizedValue.replace(/\/[^/]+$/u, ""));
	}

	return stripSlashes(normalizedValue);
}

function stripSlashes(value: string): string | null {
	const normalizedValue = value.replace(/^\/+|\/+$/g, "").trim();
	return normalizedValue || null;
}

function parseLiteralValue(expression: string): unknown {
	const trimmedExpression = expression.trim();
	if (!trimmedExpression) {
		return undefined;
	}

	if (
		(trimmedExpression.startsWith(`"`) && trimmedExpression.endsWith(`"`)) ||
		(trimmedExpression.startsWith(`'`) && trimmedExpression.endsWith(`'`))
	) {
		return unescapeQuotedValue(trimmedExpression.slice(1, -1), trimmedExpression[0]);
	}

	if (/^(true|false)$/i.test(trimmedExpression)) {
		return trimmedExpression.toLocaleLowerCase() === "true";
	}

	if (/^-?\d+(\.\d+)?$/.test(trimmedExpression)) {
		return Number(trimmedExpression);
	}

	return undefined;
}

function unescapeQuotedValue(value: string, quote: string): string {
	return value.replace(/\\(.)/g, (_, escapedCharacter: string) => {
		if (escapedCharacter === quote || escapedCharacter === "\\") {
			return escapedCharacter;
		}
		return escapedCharacter;
	});
}

