function normalizeFolderPath(folderPath: string | null | undefined): string {
	return (folderPath ?? "")
		.replace(/\\/g, "/")
		.replace(/\/+/g, "/")
		.replace(/^\/+|\/+$/g, "");
}

function joinMarkdownPath(folderPath: string, fileName: string): string {
	return folderPath ? `${folderPath}/${fileName}` : fileName;
}

export function sanitizeNewCardBaseName(title: string): string {
	const sanitizedTitle = title
		.trim()
		.replace(/[\\/:*?"<>|#^\[\]]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	return sanitizedTitle || "Untitled";
}

export function buildAvailableMarkdownPath(
	title: string,
	folderPath: string | null | undefined,
	hasExistingPath: (path: string) => boolean,
): string {
	const normalizedFolderPath = normalizeFolderPath(folderPath);
	const sanitizedBaseName = sanitizeNewCardBaseName(title);
	let candidatePath = joinMarkdownPath(normalizedFolderPath, `${sanitizedBaseName}.md`);
	let duplicateIndex = 1;
	while (hasExistingPath(candidatePath)) {
		candidatePath = joinMarkdownPath(
			normalizedFolderPath,
			`${sanitizedBaseName} ${duplicateIndex}.md`,
		);
		duplicateIndex += 1;
	}
	return candidatePath;
}

