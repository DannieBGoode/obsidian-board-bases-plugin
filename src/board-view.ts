import {
	BasesAllOptions,
	BasesEntry,
	BasesPropertyId,
	BasesView,
	BasesViewConfig,
	BooleanValue,
	DateValue,
	Keymap,
	LinkValue,
	ListValue,
	Notice,
	normalizePath,
	NullValue,
	NumberValue,
	parsePropertyId,
	QueryController,
	setIcon,
	StringValue,
	TFile,
	Value,
} from "obsidian";
import {
	getCardChipDisplayText,
	getCardLinkChipColor as getCardLinkChipColorValue,
	getPropertyLookupNames as getPropertyLookupNamesValue,
	matchesConfiguredPropertyName,
	resolveColumnIconName,
	shouldShowCardFieldLabels,
} from "./board-appearance";
import {
	formatCompletedAgeSourceLabel,
	getCompletedCutoffTimestamp,
	parseCompletionTimestampValue,
	shouldHideCompletedCard,
} from "./completion";
import {
	extractFrontmatterPrefillAssignments,
	extractNewFileFolderPath,
	inferSharedFolderPath,
} from "./filter-prefill";
import {
	buildQuickFilterOptions,
	getNextQuickFilterSelection,
	matchesQuickFilterSelection,
	normalizeQuickFilterSelection,
	resolveQuickFilterSelection,
	type QuickFilterCandidate,
	type QuickFilterOption,
} from "./quick-filters";
import { buildAvailableMarkdownPath } from "./note-path";
import {
	BasesBoardViewSettings,
	normalizeDoneColumnValue,
	normalizePropertyName,
} from "./plugin-settings";
import { isWikilink, parseWikilink as parseWikilinkValue } from "./wikilink";

type BoardColumn = {
	storageKey: string;
	value: Value | null;
	displayText: string;
	entries: BasesEntry[];
	hiddenCount: number;
	isCompleted: boolean;
	iconName: string | null;
};

type ColumnOrderMap = Record<string, string[]>;

type RenderInternalLinkOptions = {
	extraClassName?: string;
	sourcePath?: string;
	displayText?: string;
	titleText?: string;
};

type CardChipGroup = {
	propertyId: BasesPropertyId;
	linkTexts: string[];
};

type CardFieldRow = {
	propertyId: BasesPropertyId;
	value: Value;
};

type QuickFilterState = {
	propertyId: BasesPropertyId | null;
	options: QuickFilterOption[];
	selectedStorageKey: string | null;
};

export interface BasesBoardViewHost {
	getSettings(): BasesBoardViewSettings;
	registerBoardView(view: BasesBoardView): void;
	unregisterBoardView(view: BasesBoardView): void;
	openPluginSettings(): void;
}

const COLUMN_PROPERTY_KEY = "columnProperty";
const COLUMN_ORDER_KEY = "columnOrder";
const QUICK_FILTER_PROPERTY_KEY = "quickFilterProperty";
const QUICK_FILTER_VALUE_KEY = "quickFilterValue";
const EMPTY_COLUMN_KEY = "null";
const EMPTY_COLUMN_LABEL = "No value";
const CARD_DRAG_TYPE = "application/x-bases-board-card";
const COLUMN_DRAG_TYPE = "application/x-bases-board-column";
export const BASES_BOARD_VIEW_TYPE = "bases-board-view";

export class BasesBoardView extends BasesView {
	readonly type = BASES_BOARD_VIEW_TYPE;

	private readonly containerEl: HTMLElement;
	private readonly host: BasesBoardViewHost;
	private readonly controller: QueryController;
	private readonly draftTitles = new Map<string, string>();
	private readonly openComposers = new Set<string>();
	private transientQuickFilterSelection: string | null | undefined = undefined;
	private draggedFilePath: string | null = null;
	private draggedColumnKey: string | null = null;

	constructor(
		controller: QueryController,
		parentEl: HTMLElement,
		host: BasesBoardViewHost,
	) {
		super(controller);
		this.host = host;
		this.controller = controller;
		this.containerEl = parentEl.createDiv("bases-board-view");
		this.host.registerBoardView(this);
	}

	onunload(): void {
		this.host.unregisterBoardView(this);
	}

	refreshFromPluginSettings(): void {
		this.onDataUpdated();
	}

	onDataUpdated(): void {
		this.containerEl.empty();
		this.containerEl.dataset.density = this.settings.cardDisplayDensity;
		this.containerEl.dataset.preserveDenseWidth = this.settings.preserveColumnWidthInDenseModes
			? "true"
			: "false";

		const editableProperties = this.getEditableProperties();
		if (editableProperties.length === 0) {
			this.renderEmptyState(
				"Add at least one note property to this Base before using the board view.",
			);
			return;
		}

		const columnProperty = this.getColumnProperty(editableProperties);
		if (!columnProperty) {
			this.renderEmptyState("Choose a note property to define the board columns.");
			return;
		}

		const quickFilterState = this.getQuickFilterState(editableProperties, columnProperty);
		this.renderToolbar(editableProperties, columnProperty, quickFilterState);

		const boardEntries = this.getBoardEntries(quickFilterState);
		const boardColumns = this.buildColumns(columnProperty, boardEntries);
		if (boardColumns.length === 0) {
			this.renderEmptyState(
				quickFilterState.selectedStorageKey
					? "No cards match the current quick filter."
					: "This Base has no cards yet. Use Add column if you want to define empty columns first.",
			);
			return;
		}

		const completedHintColumnKey = this.getCompletedHintColumnKey(boardColumns);
		const boardScrollerEl = this.containerEl.createDiv("bases-board-view__board-scroller");
		const boardEl = boardScrollerEl.createDiv("bases-board-view__board");
		for (const column of boardColumns) {
			this.renderColumn(
				boardEl,
				columnProperty,
				column,
				column.storageKey === completedHintColumnKey,
			);
		}
	}

	private get settings(): BasesBoardViewSettings {
		return this.host.getSettings();
	}

	private getQuickFilterState(
		editableProperties: BasesPropertyId[],
		columnProperty: BasesPropertyId,
	): QuickFilterState {
		const propertyId = this.getQuickFilterProperty(editableProperties, columnProperty);
		if (!propertyId) {
			this.transientQuickFilterSelection = null;
			return {
				propertyId: null,
				options: [],
				selectedStorageKey: null,
			};
		}

		const options = this.getQuickFilterOptions(propertyId);
		if (options.length <= 1) {
			this.transientQuickFilterSelection = null;
			return {
				propertyId,
				options,
				selectedStorageKey: null,
			};
		}

		const selectedStorageKey = resolveQuickFilterSelection(
			null,
			this.transientQuickFilterSelection,
			options,
		);
		this.transientQuickFilterSelection = selectedStorageKey;
		return {
			propertyId,
			options,
			selectedStorageKey,
		};
	}

	private getQuickFilterProperty(
		editableProperties: BasesPropertyId[],
		columnProperty: BasesPropertyId,
	): BasesPropertyId | null {
		const configuredProperty = this.config.getAsPropertyId(QUICK_FILTER_PROPERTY_KEY);
		if (
			configuredProperty &&
			configuredProperty !== columnProperty &&
			editableProperties.includes(configuredProperty)
		) {
			return configuredProperty;
		}
		return null;
	}

	private getCompletedHintColumnKey(columns: BoardColumn[]): string | null {
		if (!this.settings.hideCompletedCards) {
			return null;
		}

		return columns.find((column) => column.isCompleted)?.storageKey ?? null;
	}

	private renderToolbar(
		editableProperties: BasesPropertyId[],
		selectedProperty: BasesPropertyId,
		quickFilterState: QuickFilterState,
	): void {
		const toolbarEl = this.containerEl.createDiv("bases-board-view__toolbar");
		const mainEl = toolbarEl.createDiv("bases-board-view__toolbar-main");
		const selectorWrapEl = mainEl.createDiv("bases-board-view__selector");
		selectorWrapEl.createSpan({
			cls: "bases-board-view__selector-label",
			text: "Columns by",
		});

		const selectEl = selectorWrapEl.createEl("select", {
			cls: "bases-board-view__selector-input",
		});

		for (const propertyId of editableProperties) {
			selectEl.createEl("option", {
				text: this.config.getDisplayName(propertyId),
				value: propertyId,
			});
		}

		selectEl.value = selectedProperty;
		selectEl.addEventListener("change", () => {
			this.config.set(COLUMN_PROPERTY_KEY, selectEl.value);
			if (this.config.getAsPropertyId(QUICK_FILTER_PROPERTY_KEY) === selectEl.value) {
				this.config.set(QUICK_FILTER_PROPERTY_KEY, null);
				this.transientQuickFilterSelection = null;
			}
			this.onDataUpdated();
		});

		const addColumnButtonEl = mainEl.createEl("button", {
			cls: "bases-board-view__toolbar-button",
			text: "Add column",
		});
		addColumnButtonEl.type = "button";
		const addIconEl = addColumnButtonEl.createSpan("bases-board-view__toolbar-button-icon");
		setIcon(addIconEl, "plus");
		addColumnButtonEl.addEventListener("click", () => {
			this.promptForColumn(selectedProperty);
		});

		this.renderQuickFilters(mainEl, quickFilterState);
	}

	private renderQuickFilters(
		mainEl: HTMLElement,
		quickFilterState: QuickFilterState,
	): void {
		if (!quickFilterState.propertyId || quickFilterState.options.length <= 1) {
			return;
		}

		const propertyDisplayName = this.config.getDisplayName(quickFilterState.propertyId);
		const quickFiltersEl = mainEl.createDiv("bases-board-view__quick-filters");
		quickFiltersEl.setAttribute("aria-label", `${propertyDisplayName} quick filters`);
		quickFiltersEl.title = `${propertyDisplayName} quick filters`;

		const renderChip = (
			storageKey: string | null,
			label: string,
			isActive: boolean,
			title: string,
		): void => {
			const chipEl = quickFiltersEl.createEl("button", {
				cls: "bases-board-view__quick-filter-chip",
				text: label,
			});
			chipEl.type = "button";
			chipEl.title = title;
			if (isActive) {
				chipEl.classList.add("is-active");
			}
			chipEl.addEventListener("click", () => {
				const nextStorageKey = getNextQuickFilterSelection(
					quickFilterState.selectedStorageKey,
					storageKey,
				);
				this.transientQuickFilterSelection = nextStorageKey;
				this.onDataUpdated();
			});
		};

		renderChip(
			null,
			"All",
			!quickFilterState.selectedStorageKey,
			`Show all cards for ${propertyDisplayName}`,
		);
		for (const option of quickFilterState.options) {
			renderChip(
				option.storageKey,
				option.label,
				quickFilterState.selectedStorageKey === option.storageKey,
				`Filter ${propertyDisplayName}: ${option.label}`,
			);
		}
	}

	private renderColumn(
		boardEl: HTMLElement,
		columnProperty: BasesPropertyId,
		column: BoardColumn,
		showCompletedAgeHint: boolean,
	): void {
		const columnEl = boardEl.createDiv("bases-board-view__column");
		columnEl.dataset.columnKey = column.storageKey;
		if (column.isCompleted) {
			columnEl.classList.add("is-completed-column");
		}
		if (column.hiddenCount > 0) {
			columnEl.classList.add("has-hidden-cards");
		}

		columnEl.addEventListener("dragover", (event) => {
			if (!this.isColumnDragEvent(event)) {
				return;
			}
			event.preventDefault();
			columnEl.classList.add("is-column-drop-target");
			if (event.dataTransfer) {
				event.dataTransfer.dropEffect = "move";
			}
		});
		columnEl.addEventListener("dragleave", () => {
			columnEl.classList.remove("is-column-drop-target");
		});
		columnEl.addEventListener("drop", (event) => {
			if (!this.isColumnDragEvent(event)) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			columnEl.classList.remove("is-column-drop-target");
			const sourceKey =
				event.dataTransfer?.getData(COLUMN_DRAG_TYPE) ?? this.draggedColumnKey;
			if (!sourceKey || sourceKey === column.storageKey) {
				return;
			}
			this.reorderColumns(columnProperty, sourceKey, column.storageKey);
		});

		const headerEl = columnEl.createDiv("bases-board-view__column-header");
		const titleWrapEl = headerEl.createDiv("bases-board-view__column-title-wrap");
		const headingEl = titleWrapEl.createDiv("bases-board-view__column-heading");
		if (column.iconName) {
			const iconEl = headingEl.createSpan("bases-board-view__column-icon");
			setIcon(iconEl, column.iconName);
		}
		const titleEl = headingEl.createEl("h3", {
			cls: "bases-board-view__column-title",
		});
		this.renderValue(titleEl, column.value, column.displayText, column.entries[0]?.file.path ?? "");
		if (column.isCompleted) {
			const metaEl = titleWrapEl.createDiv("bases-board-view__column-meta");
			metaEl.createSpan({
				cls: "bases-board-view__column-state",
				text: "Completed",
			});
			if (showCompletedAgeHint && this.settings.hideCompletedCards) {
				const ageChipEl = metaEl.createEl("button", {
					cls: "bases-board-view__hint-chip bases-board-view__hint-chip-button bases-board-view__column-age-chip",
					text: this.getCompletedVisibilityHintText(),
				});
				ageChipEl.type = "button";
				ageChipEl.setAttribute("aria-label", "Open completed card visibility settings");
				ageChipEl.title = "Open completed card visibility settings";
				ageChipEl.addEventListener("click", () => {
					this.host.openPluginSettings();
				});
			}
		}

		const controlsEl = headerEl.createDiv("bases-board-view__column-controls");
		controlsEl.createSpan({
			cls: "bases-board-view__column-count",
			text: String(column.entries.length),
		});
		if (column.hiddenCount > 0) {
			controlsEl.createSpan({
				cls: "bases-board-view__column-hidden-count",
				text: `${column.hiddenCount} hidden`,
			});
		}

		if (column.entries.length === 0) {
			const removeButtonEl = controlsEl.createEl("button", {
				cls: "bases-board-view__column-remove",
			});
			removeButtonEl.type = "button";
			removeButtonEl.setAttribute("aria-label", "Remove empty column");
			setIcon(removeButtonEl, "x");
			removeButtonEl.addEventListener("click", () => {
				this.removeEmptyColumn(columnProperty, column.storageKey);
			});
		}

		const handleEl = controlsEl.createEl("button", {
			cls: "bases-board-view__column-handle",
		});
		handleEl.type = "button";
		handleEl.draggable = true;
		handleEl.setAttribute("aria-label", "Reorder column");
		setIcon(handleEl, "grip-horizontal");
		handleEl.addEventListener("dragstart", (event) => {
			event.stopPropagation();
			this.draggedColumnKey = column.storageKey;
			columnEl.classList.add("is-column-dragging");
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = "move";
				event.dataTransfer.setData(COLUMN_DRAG_TYPE, column.storageKey);
			}
		});
		handleEl.addEventListener("dragend", () => {
			this.draggedColumnKey = null;
			this.clearColumnDragState();
		});

		const bodyEl = columnEl.createDiv("bases-board-view__column-body");
		bodyEl.addEventListener("dragover", (event) => {
			if (!this.isCardDragEvent(event)) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			bodyEl.classList.add("is-drop-target");
			if (event.dataTransfer) {
				event.dataTransfer.dropEffect = "move";
			}
		});
		bodyEl.addEventListener("dragleave", () => bodyEl.classList.remove("is-drop-target"));
		bodyEl.addEventListener("drop", async (event) => {
			if (!this.isCardDragEvent(event)) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			bodyEl.classList.remove("is-drop-target");
			const filePath =
				event.dataTransfer?.getData(CARD_DRAG_TYPE) ?? this.draggedFilePath;
			if (!filePath) {
				return;
			}

			const file = this.app.vault.getAbstractFileByPath(filePath);
			if (!(file instanceof TFile)) {
				return;
			}

			await this.moveFileToColumn(file, columnProperty, column.value);
		});

		if (column.entries.length === 0) {
			bodyEl.createDiv({
				cls: "bases-board-view__column-placeholder",
				text:
					column.hiddenCount > 0
						? "Older completed cards are hidden."
						: "No cards yet.",
			});
		}

		for (const entry of column.entries) {
			this.renderCard(bodyEl, columnProperty, entry);
		}

		if (column.hiddenCount > 0) {
			columnEl.createDiv({
				cls: "bases-board-view__column-footnote",
				text: `${column.hiddenCount} completed card${
					column.hiddenCount === 1 ? "" : "s"
				} hidden because they are older than ${this.settings.hideCompletedAfterDays} day${
					this.settings.hideCompletedAfterDays === 1 ? "" : "s"
				}.`,
			});
		}

		this.renderComposer(columnEl, columnProperty, column);
	}

	private renderCard(
		columnBodyEl: HTMLElement,
		columnProperty: BasesPropertyId,
		entry: BasesEntry,
	): void {
		const cardEl = columnBodyEl.createDiv("bases-board-view__card");
		cardEl.draggable = true;
		cardEl.addEventListener("dragstart", (event) => {
			this.draggedFilePath = entry.file.path;
			cardEl.classList.add("is-dragging");
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = "move";
				event.dataTransfer.setData(CARD_DRAG_TYPE, entry.file.path);
			}
		});
		cardEl.addEventListener("dragend", () => {
			this.draggedFilePath = null;
			cardEl.classList.remove("is-dragging");
			this.clearCardDragState();
		});

		const cardHeaderEl = cardEl.createDiv("bases-board-view__card-header");
		const titleButtonEl = cardHeaderEl.createEl("button", {
			cls: "bases-board-view__card-title",
			text: entry.file.basename,
		});
		titleButtonEl.type = "button";
		titleButtonEl.addEventListener("click", (event) => {
			void this.app.workspace.openLinkText(
				entry.file.path,
				"",
				Keymap.isModEvent(event),
			);
		});

		const dragHandleEl = cardHeaderEl.createSpan("bases-board-view__drag-handle");
		setIcon(dragHandleEl, "grip-vertical");

		const chipGroups: CardChipGroup[] = [];
		const fieldRows: CardFieldRow[] = [];
		const visibleProperties = this.getVisibleCardProperties(columnProperty);
		for (const propertyId of visibleProperties) {
			const value = entry.getValue(propertyId);
			if (this.isEmptyValue(value)) {
				continue;
			}

			const chipLinkTexts = this.getCardLinkChipLinkTexts(propertyId, value);
			if (chipLinkTexts) {
				chipGroups.push({ propertyId, linkTexts: chipLinkTexts });
				continue;
			}

			const canonicalValue = this.getCanonicalValue(value);
			if (!canonicalValue) {
				continue;
			}
			fieldRows.push({ propertyId, value: canonicalValue });
		}

		if (chipGroups.length > 0) {
			this.renderCardChipGroupRow(cardEl, chipGroups, entry.file.path);
		}

		const showCardFieldLabels = shouldShowCardFieldLabels(this.getCardDisplayDensity());
		for (const fieldRow of fieldRows) {
			const rowEl = cardEl.createDiv("bases-board-view__card-field");
			if (showCardFieldLabels) {
				rowEl.createSpan({
					cls: "bases-board-view__card-field-label",
					text: this.config.getDisplayName(fieldRow.propertyId),
				});
			}
			const valueEl = rowEl.createDiv("bases-board-view__card-field-value");
			this.renderValue(valueEl, fieldRow.value, fieldRow.value.toString(), entry.file.path);
		}
	}

	private renderCardChipGroupRow(
		cardEl: HTMLElement,
		chipGroups: CardChipGroup[],
		sourcePath: string,
	): void {
		const chipRowEl = cardEl.createDiv("bases-board-view__card-chip-row");
		for (const chipGroup of chipGroups) {
			this.renderCardLinkChips(chipRowEl, chipGroup.propertyId, chipGroup.linkTexts, sourcePath);
		}
	}

	private renderCardLinkChips(
		chipRowEl: HTMLElement,
		propertyId: BasesPropertyId,
		linkTexts: string[],
		sourcePath: string,
	): void {
		const chipFieldEl = chipRowEl.createDiv("bases-board-view__card-chip-field");
		chipFieldEl.style.setProperty(
			"--bases-board-view-chip-color",
			this.getCardLinkChipColor(propertyId),
		);

		const density = this.getCardDisplayDensity();
		for (const linkText of linkTexts) {
			const parsedLink = this.parseWikilink(linkText);
			const fullDisplayText = parsedLink?.displayText ?? linkText;
			const chipDisplayText = getCardChipDisplayText(fullDisplayText, density);
			this.renderInternalLink(chipFieldEl, linkText, {
				extraClassName: "bases-board-view__card-chip",
				sourcePath,
				displayText: chipDisplayText,
				titleText: chipDisplayText === fullDisplayText ? undefined : fullDisplayText,
			});
		}
	}

	private getCardLinkChipLinkTexts(
		propertyId: BasesPropertyId,
		value: Value | null,
	): string[] | null {
		const configuredPropertyNames = this.getCardLinkChipPropertyNames();
		if (configuredPropertyNames.size === 0) {
			return null;
		}

		const propertyName = parsePropertyId(propertyId).name;
		const displayName = this.config.getDisplayName(propertyId);
		if (!matchesConfiguredPropertyName(propertyName, displayName, configuredPropertyNames)) {
			return null;
		}

		return this.getInternalLinkTexts(value);
	}

	private getInternalLinkTexts(value: Value | null): string[] | null {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return null;
		}

		if (canonicalValue instanceof ListValue) {
			const linkTexts: string[] = [];
			for (let index = 0; index < canonicalValue.length(); index += 1) {
				const item = this.getCanonicalValue(canonicalValue.get(index));
				if (!item) {
					continue;
				}

				const linkText = this.extractInternalLinkText(item);
				if (!linkText) {
					return null;
				}
				linkTexts.push(linkText);
			}
			return linkTexts.length > 0 ? linkTexts : null;
		}

		const linkText = this.extractInternalLinkText(canonicalValue);
		return linkText ? [linkText] : null;
	}

	private getPropertyLookupNames(propertyId: BasesPropertyId): string[] {
		return getPropertyLookupNamesValue(
			parsePropertyId(propertyId).name,
			this.config.getDisplayName(propertyId),
		);
	}

	private getCardLinkChipPropertyNames(): Set<string> {
		return new Set(
			this.settings.linkChipProperties
				.map((value) => normalizePropertyName(value))
				.filter(Boolean),
		);
	}

	private getCardLinkChipColor(propertyId: BasesPropertyId): string {
		const lookupKey = this.getPropertyLookupNames(propertyId)[0] ?? propertyId;
		return getCardLinkChipColorValue(lookupKey);
	}

	private getCardDisplayDensity(): BasesBoardViewSettings["cardDisplayDensity"] {
		return this.settings.cardDisplayDensity;
	}

	private renderComposer(
		columnEl: HTMLElement,
		columnProperty: BasesPropertyId,
		column: BoardColumn,
	): void {
		const composerEl = columnEl.createDiv("bases-board-view__composer");
		const isOpen = this.openComposers.has(column.storageKey);

		if (!isOpen) {
			const openButtonEl = composerEl.createEl("button", {
				cls: "bases-board-view__composer-toggle",
				text: "New card",
			});
			openButtonEl.type = "button";
			const iconEl = openButtonEl.createSpan("bases-board-view__composer-toggle-icon");
			setIcon(iconEl, "plus");
			openButtonEl.addEventListener("click", () => {
				this.openComposers.add(column.storageKey);
				this.onDataUpdated();
			});
			return;
		}

		const inputEl = composerEl.createEl("input", {
			cls: "bases-board-view__composer-input",
			type: "text",
			placeholder: `Add a card to ${column.displayText}`,
		});
		inputEl.value = this.draftTitles.get(column.storageKey) ?? "";
		inputEl.addEventListener("input", () => {
			this.draftTitles.set(column.storageKey, inputEl.value);
		});
		inputEl.addEventListener("keydown", (event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				void this.createCardInColumn(columnProperty, column);
			}
			if (event.key === "Escape") {
				this.closeComposer(column.storageKey);
			}
		});

		const actionsEl = composerEl.createDiv("bases-board-view__composer-actions");
		const addButtonEl = actionsEl.createEl("button", {
			cls: "bases-board-view__composer-submit",
			text: "Add",
		});
		addButtonEl.type = "button";
		addButtonEl.addEventListener("click", () => {
			void this.createCardInColumn(columnProperty, column);
		});

		const cancelButtonEl = actionsEl.createEl("button", {
			cls: "bases-board-view__composer-cancel",
			text: "Cancel",
		});
		cancelButtonEl.type = "button";
		cancelButtonEl.addEventListener("click", () => this.closeComposer(column.storageKey));

		window.setTimeout(() => inputEl.focus(), 0);
	}

	private buildColumns(columnProperty: BasesPropertyId, entries: BasesEntry[]): BoardColumn[] {
		const columnsByKey = new Map<string, BoardColumn>();
		for (const entry of entries) {
			const rawValue = entry.getValue(columnProperty);
			const canonicalValue = this.getCanonicalValue(rawValue);
			const storageKey = this.encodeValue(canonicalValue);
			const existingColumn = columnsByKey.get(storageKey);
			if (existingColumn) {
				existingColumn.entries.push(entry);
				continue;
			}

			columnsByKey.set(
				storageKey,
				this.createColumn(storageKey, rawValue ?? canonicalValue, [entry]),
			);
		}

		const savedOrder = this.getColumnOrder(columnProperty);
		const orderedColumns: BoardColumn[] = [];
		for (const storageKey of savedOrder) {
			const existingColumn = columnsByKey.get(storageKey);
			if (existingColumn) {
				orderedColumns.push(existingColumn);
				columnsByKey.delete(storageKey);
				continue;
			}
			orderedColumns.push(this.createColumnFromStorageKey(storageKey));
		}

		for (const column of columnsByKey.values()) {
			orderedColumns.push(column);
		}

		const nextOrder = orderedColumns.map((column) => column.storageKey);
		if (!this.areStringArraysEqual(savedOrder, nextOrder)) {
			this.setColumnOrder(columnProperty, nextOrder);
		}

		return orderedColumns.map((column) => this.applyColumnVisibilityRules(column));
	}

	private getBoardEntries(quickFilterState: QuickFilterState): BasesEntry[] {
		if (!quickFilterState.propertyId || !quickFilterState.selectedStorageKey) {
			return this.data.data;
		}

		const propertyId = quickFilterState.propertyId;
		const selectedStorageKey = quickFilterState.selectedStorageKey;
		return this.data.data.filter((entry) => {
			return matchesQuickFilterSelection(
				this.getQuickFilterStorageKeys(entry, propertyId),
				selectedStorageKey,
			);
		});
	}

	private getQuickFilterOptions(propertyId: BasesPropertyId): QuickFilterOption[] {
		const candidates: QuickFilterCandidate[] = [];
		for (const entry of this.data.data) {
			const seenStorageKeys = new Set<string>();
			for (const value of this.getQuickFilterCandidateValues(entry.getValue(propertyId))) {
				const storageKey = this.encodeValue(value);
				if (storageKey === EMPTY_COLUMN_KEY || seenStorageKeys.has(storageKey)) {
					continue;
				}
				seenStorageKeys.add(storageKey);
				candidates.push({
					entryId: entry.file.path,
					storageKey,
					label: this.getPlainTextForValue(value),
				});
			}
		}

		return buildQuickFilterOptions(candidates);
	}

	private getQuickFilterStorageKeys(
		entry: BasesEntry,
		propertyId: BasesPropertyId,
	): string[] {
		const storageKeys = new Set<string>();
		for (const value of this.getQuickFilterCandidateValues(entry.getValue(propertyId))) {
			storageKeys.add(this.encodeValue(value));
		}
		return [...storageKeys];
	}

	private getQuickFilterCandidateValues(value: Value | null): Value[] {
		const collectedValues: Value[] = [];
		const collectValues = (candidateValue: Value | null): void => {
			const canonicalValue = this.getCanonicalValue(candidateValue);
			if (!canonicalValue) {
				return;
			}
			if (canonicalValue instanceof ListValue) {
				for (let index = 0; index < canonicalValue.length(); index += 1) {
					collectValues(canonicalValue.get(index));
				}
				return;
			}
			collectedValues.push(canonicalValue);
		};

		collectValues(value);
		return collectedValues;
	}

	private getEditableProperties(): BasesPropertyId[] {
		return this.allProperties.filter((propertyId) => {
			return parsePropertyId(propertyId).type === "note";
		});
	}

	private getColumnProperty(
		editableProperties: BasesPropertyId[],
	): BasesPropertyId | null {
		const configuredProperty = this.config.getAsPropertyId(COLUMN_PROPERTY_KEY);
		if (
			configuredProperty &&
			editableProperties.includes(configuredProperty)
		) {
			return configuredProperty;
		}

		const fallbackProperty = editableProperties[0] ?? null;
		if (fallbackProperty) {
			this.config.set(COLUMN_PROPERTY_KEY, fallbackProperty);
		}
		return fallbackProperty;
	}
	private getVisibleCardProperties(columnProperty: BasesPropertyId): BasesPropertyId[] {
		const orderedProperties = this.config.getOrder().filter((propertyId) => {
			return propertyId !== columnProperty && propertyId !== "file.name";
		});

		if (orderedProperties.length > 0) {
			return orderedProperties;
		}

		return this.data.properties.filter((propertyId) => {
			return propertyId !== columnProperty && propertyId !== "file.name";
		});
	}

	private createColumn(
		storageKey: string,
		value: Value | null,
		entries: BasesEntry[],
	): BoardColumn {
		return {
			storageKey,
			value,
			displayText: this.getDisplayTextForValue(value),
			entries,
			hiddenCount: 0,
			isCompleted: false,
			iconName: null,
		};
	}

	private createColumnFromStorageKey(storageKey: string): BoardColumn {
		const value = this.decodeStoredValue(storageKey);
		return this.createColumn(storageKey, value, []);
	}

	private applyColumnVisibilityRules(column: BoardColumn): BoardColumn {
		const isCompleted = this.isCompletedValue(column.value);
		if (!isCompleted || !this.settings.hideCompletedCards) {
			return {
				...column,
				isCompleted,
				hiddenCount: 0,
				iconName: this.getColumnIconName(column.value, column.displayText, isCompleted),
			};
		}

		const cutoffTimestamp = getCompletedCutoffTimestamp(
			this.settings.hideCompletedAfterDays,
		);
		const visibleEntries: BasesEntry[] = [];
		let hiddenCount = 0;

		for (const entry of column.entries) {
			const completedTimestamp = this.getCompletionTimestamp(entry);
			if (shouldHideCompletedCard(completedTimestamp, cutoffTimestamp)) {
				hiddenCount += 1;
				continue;
			}
			visibleEntries.push(entry);
		}

		return {
			...column,
			entries: visibleEntries,
			hiddenCount,
			isCompleted: true,
			iconName: this.getColumnIconName(column.value, column.displayText, true),
		};
	}

	private isCompletedValue(value: Value | null): boolean {
		const completedNames = this.getCompletedColumnNames();
		if (completedNames.size === 0) {
			return false;
		}

		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return false;
		}

		if (canonicalValue instanceof ListValue) {
			for (let index = 0; index < canonicalValue.length(); index += 1) {
				const item = this.getCanonicalValue(canonicalValue.get(index));
				if (!item) {
					continue;
				}
				if (completedNames.has(normalizeDoneColumnValue(item.toString()))) {
					return true;
				}
			}
			return false;
		}

		return completedNames.has(normalizeDoneColumnValue(canonicalValue.toString()));
	}

	private getCanonicalValue(value: Value | null): Value | null {
		if (this.isEmptyValue(value)) {
			return null;
		}

		if (value instanceof ListValue) {
			const items: Value[] = [];
			for (let index = 0; index < value.length(); index += 1) {
				const item = this.getCanonicalValue(value.get(index));
				if (!item) {
					continue;
				}
				items.push(item);
			}
			if (items.length === 0) {
				return null;
			}
			if (items.length === 1) {
				return items[0];
			}
			return new ListValue(items);
		}

		return value;
	}

	private getDisplayTextForValue(value: Value | null): string {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return EMPTY_COLUMN_LABEL;
		}
		return this.getPlainTextForValue(canonicalValue);
	}

	private getPlainTextForValue(value: Value): string {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return "";
		}

		if (canonicalValue instanceof ListValue) {
			const parts: string[] = [];
			for (let index = 0; index < canonicalValue.length(); index += 1) {
				const item = this.getCanonicalValue(canonicalValue.get(index));
				if (!item) {
					continue;
				}
				parts.push(this.getPlainTextForValue(item));
			}
			return parts.join(", ");
		}

		const linkText = this.extractInternalLinkText(canonicalValue);
		if (linkText) {
			return this.parseWikilink(linkText)?.displayText ?? canonicalValue.toString();
		}

		return canonicalValue.toString();
	}

	private getColumnIconName(
		value: Value | null,
		displayText: string,
		isCompleted: boolean,
	): string | null {
		const canonicalValue = this.getCanonicalValue(value);
		return resolveColumnIconName({
			displayText,
			plainValueText: canonicalValue ? this.getPlainTextForValue(canonicalValue) : null,
			rawValueText: canonicalValue?.toString() ?? null,
			isCompleted,
			overrides: this.settings.columnIconOverrides,
		});
	}

	private isEmptyValue(value: Value | null): boolean {
		if (!value || value instanceof NullValue) {
			return true;
		}
		if (value instanceof ListValue) {
			return value.length() === 0;
		}
		return value.toString().trim().length === 0;
	}

	private encodeValue(value: Value | null): string {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return EMPTY_COLUMN_KEY;
		}
		if (canonicalValue instanceof BooleanValue) {
			return `boolean:${canonicalValue.toString()}`;
		}
		if (canonicalValue instanceof NumberValue) {
			return `number:${canonicalValue.toString()}`;
		}
		if (canonicalValue instanceof LinkValue) {
			return `link:${encodeURIComponent(canonicalValue.toString())}`;
		}
		if (canonicalValue instanceof ListValue) {
			const items: string[] = [];
			for (let index = 0; index < canonicalValue.length(); index += 1) {
				items.push(this.encodeValue(canonicalValue.get(index)));
			}
			return `list:${encodeURIComponent(JSON.stringify(items))}`;
		}
		return `text:${encodeURIComponent(canonicalValue.toString())}`;
	}

	private decodeStoredValue(storageKey: string): Value | null {
		if (storageKey === EMPTY_COLUMN_KEY) {
			return null;
		}

		const separatorIndex = storageKey.indexOf(":");
		if (separatorIndex < 0) {
			return this.parseLooseValue(storageKey);
		}

		const kind = storageKey.slice(0, separatorIndex);
		const payload = decodeURIComponent(storageKey.slice(separatorIndex + 1));
		switch (kind) {
			case "boolean":
				return new BooleanValue(payload === "true");
			case "number":
				return new NumberValue(Number(payload));
			case "link":
				return LinkValue.parseFromString(this.app, payload, "") ?? new StringValue(payload);
			case "list": {
				try {
					const items = JSON.parse(payload) as string[];
					return new ListValue(
						items.map((item) => this.decodeStoredValue(item) ?? NullValue.value),
					);
				} catch {
					return new StringValue(payload);
				}
			}
			default:
				return this.parseLooseValue(payload);
		}
	}

	private parseLooseValue(rawValue: string): Value {
		const trimmedValue = rawValue.trim();
		const linkValue = LinkValue.parseFromString(this.app, trimmedValue, "");
		if (linkValue) {
			return linkValue;
		}
		if (trimmedValue === "true" || trimmedValue === "false") {
			return new BooleanValue(trimmedValue === "true");
		}
		if (/^-?\d+(\.\d+)?$/.test(trimmedValue)) {
			return new NumberValue(Number(trimmedValue));
		}
		return new StringValue(trimmedValue);
	}

	private canonicalizeStorageKey(storageKey: string): string {
		return this.encodeValue(this.decodeStoredValue(storageKey));
	}

	private getStoredColumnOrders(): ColumnOrderMap {
		const rawValue = this.config.get(COLUMN_ORDER_KEY);
		if (!rawValue || typeof rawValue !== "object" || Array.isArray(rawValue)) {
			return {};
		}

		const orders: ColumnOrderMap = {};
		for (const [propertyId, value] of Object.entries(rawValue as Record<string, unknown>)) {
			if (!Array.isArray(value)) {
				continue;
			}
			const normalizedValues = value
				.filter((item): item is string => typeof item === "string")
				.map((item) => this.canonicalizeStorageKey(item));
			orders[propertyId] = this.uniqueStrings(normalizedValues);
		}
		return orders;
	}
	private getColumnOrder(columnProperty: BasesPropertyId): string[] {
		return this.getStoredColumnOrders()[columnProperty] ?? [];
	}

	private setColumnOrder(columnProperty: BasesPropertyId, order: string[]): void {
		const nextOrder = this.uniqueStrings(order.map((value) => this.canonicalizeStorageKey(value)));
		const allOrders = this.getStoredColumnOrders();
		if (nextOrder.length === 0) {
			delete allOrders[columnProperty];
		} else {
			allOrders[columnProperty] = nextOrder;
		}
		this.config.set(COLUMN_ORDER_KEY, allOrders);
	}

	private uniqueStrings(values: string[]): string[] {
		const uniqueValues: string[] = [];
		for (const value of values) {
			if (!value || uniqueValues.includes(value)) {
				continue;
			}
			uniqueValues.push(value);
		}
		return uniqueValues;
	}

	private areStringArraysEqual(left: string[], right: string[]): boolean {
		if (left.length !== right.length) {
			return false;
		}
		return left.every((value, index) => value === right[index]);
	}

	private getRenderedColumnKeys(): string[] {
		return Array.from(
			this.containerEl.querySelectorAll<HTMLElement>(".bases-board-view__column"),
		)
			.map((columnEl) => columnEl.dataset.columnKey ?? "")
			.filter((value) => value.length > 0);
	}

	private reorderColumns(
		columnProperty: BasesPropertyId,
		sourceKey: string,
		targetKey: string,
	): void {
		const renderedKeys = this.getRenderedColumnKeys();
		if (renderedKeys.length === 0) {
			return;
		}

		const withoutSource = renderedKeys.filter((storageKey) => storageKey !== sourceKey);
		const targetIndex = withoutSource.indexOf(targetKey);
		if (targetIndex < 0) {
			return;
		}

		withoutSource.splice(targetIndex, 0, sourceKey);
		this.setColumnOrder(columnProperty, withoutSource);
		this.onDataUpdated();
	}

	private removeEmptyColumn(
		columnProperty: BasesPropertyId,
		storageKey: string,
	): void {
		const nextOrder = this.getColumnOrder(columnProperty).filter((value) => value !== storageKey);
		this.setColumnOrder(columnProperty, nextOrder);
		this.closeComposer(storageKey);
	}

	private promptForColumn(columnProperty: BasesPropertyId): void {
		const input = window.prompt(
			"Column value. Use wikilink syntax like [[Project]] if this property stores internal links.",
		);
		if (!input) {
			return;
		}

		const normalizedInput = input.trim();
		if (!normalizedInput) {
			return;
		}

		const storageKey = this.encodeValue(this.parseLooseValue(normalizedInput));
		const currentOrder = this.getColumnOrder(columnProperty);
		if (currentOrder.includes(storageKey)) {
			new Notice("That column already exists in this board.");
			return;
		}

		this.setColumnOrder(columnProperty, [...currentOrder, storageKey]);
		this.onDataUpdated();
	}

	private renderValue(
		containerEl: HTMLElement,
		value: Value | null,
		fallbackText: string,
		sourcePath = "",
	): void {
		containerEl.empty();
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			containerEl.setText(fallbackText);
			return;
		}

		this.renderInlineValue(containerEl, canonicalValue, sourcePath);
	}

	private renderInlineValue(containerEl: HTMLElement, value: Value, sourcePath = ""): void {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return;
		}

		if (canonicalValue instanceof ListValue) {
			let hasRenderedItem = false;
			for (let index = 0; index < canonicalValue.length(); index += 1) {
				const item = this.getCanonicalValue(canonicalValue.get(index));
				if (!item) {
					continue;
				}
				if (hasRenderedItem) {
					containerEl.createSpan({
						cls: "bases-board-view__value-separator",
						text: ", ",
					});
				}
				this.renderInlineValue(containerEl, item, sourcePath);
				hasRenderedItem = true;
			}
			return;
		}

		const linkText = this.extractInternalLinkText(canonicalValue);
		if (linkText) {
			this.renderInternalLink(containerEl, linkText, { sourcePath });
			return;
		}

		containerEl.createSpan({ text: canonicalValue.toString() });
	}

	private extractInternalLinkText(value: Value): string | null {
		if (value instanceof LinkValue) {
			return value.toString();
		}
		const rawValue = value.toString().trim();
		return isWikilink(rawValue) ? rawValue : null;
	}

	private renderInternalLink(
		containerEl: HTMLElement,
		rawLinkText: string,
		options: RenderInternalLinkOptions = {},
	): void {
		const parsedLink = this.parseWikilink(rawLinkText);
		if (!parsedLink) {
			containerEl.createSpan({ text: rawLinkText });
			return;
		}

		const classNames = ["internal-link", "bases-board-view__value-link"];
		if (options.extraClassName) {
			classNames.push(options.extraClassName);
		}

		const isResolved = this.isResolvedInternalLink(parsedLink.linktext, options.sourcePath ?? "");
		if (!isResolved) {
			classNames.push("is-unresolved", "bases-board-view__value-link--missing");
		}

		const displayText = options.displayText ?? parsedLink.displayText;
		const titleText = options.titleText ?? (isResolved ? undefined : `${parsedLink.displayText} (missing)`);
		const linkEl = containerEl.createEl("a", {
			cls: classNames.join(" "),
			text: displayText,
			href: parsedLink.linktext,
		});
		if (titleText) {
			linkEl.setAttribute("title", titleText);
		}
		linkEl.setAttribute("aria-label", titleText ?? parsedLink.displayText);
		linkEl.addEventListener("click", (event) => {
			event.preventDefault();
			void this.app.workspace.openLinkText(
				parsedLink.linktext,
				options.sourcePath ?? "",
				Keymap.isModEvent(event),
			);
		});
	}

	private isResolvedInternalLink(linkPath: string, sourcePath: string): boolean {
		return Boolean(this.app.metadataCache.getFirstLinkpathDest(linkPath, sourcePath));
	}

	private parseWikilink(rawLinkText: string): { linktext: string; displayText: string } | null {
		return parseWikilinkValue(rawLinkText);
	}

	private isCardDragEvent(event: DragEvent): boolean {
		return Boolean(
			this.draggedFilePath || event.dataTransfer?.types.includes(CARD_DRAG_TYPE),
		);
	}

	private isColumnDragEvent(event: DragEvent): boolean {
		return Boolean(
			this.draggedColumnKey || event.dataTransfer?.types.includes(COLUMN_DRAG_TYPE),
		);
	}

	private clearCardDragState(): void {
		this.containerEl.querySelectorAll(".is-drop-target").forEach((element) => {
			element.classList.remove("is-drop-target");
		});
	}

	private clearColumnDragState(): void {
		this.containerEl.querySelectorAll(".is-column-drop-target").forEach((element) => {
			element.classList.remove("is-column-drop-target");
		});
		this.containerEl.querySelectorAll(".is-column-dragging").forEach((element) => {
			element.classList.remove("is-column-dragging");
		});
	}

	private getCompletedColumnNames(): Set<string> {
		return new Set(
			this.settings.doneColumnValues.map((value) => normalizeDoneColumnValue(value)).filter(Boolean),
		);
	}

	private getCompletedVisibilityHintText(): string {
		const dayLabel = `${this.settings.hideCompletedAfterDays}d`;
		const sourceLabel = formatCompletedAgeSourceLabel(
			this.settings.completedCardAgeSource,
			this.settings.completedCardAgeProperty,
		);
		return `${dayLabel} - ${sourceLabel}`;
	}

	private getCompletionTimestamp(entry: BasesEntry): number | null {
		if (this.settings.completedCardAgeSource === "property") {
			const propertyId = this.getCompletedAgePropertyId();
			if (!propertyId) {
				return null;
			}
			return this.getTimestampForValue(entry.getValue(propertyId));
		}

		return Number.isFinite(entry.file.stat.mtime) ? entry.file.stat.mtime : null;
	}

	private getCompletedAgePropertyId(): BasesPropertyId | null {
		const configuredPropertyName = normalizePropertyName(this.settings.completedCardAgeProperty);
		if (!configuredPropertyName) {
			return null;
		}

		for (const propertyId of this.allProperties) {
			if (parsePropertyId(propertyId).type !== "note") {
				continue;
			}

			const propertyName = parsePropertyId(propertyId).name;
			const displayName = this.config.getDisplayName(propertyId);
			if (matchesConfiguredPropertyName(propertyName, displayName, [configuredPropertyName])) {
				return propertyId;
			}
		}

		return null;
	}

	private getTimestampForValue(value: Value | null): number | null {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			return null;
		}

		if (canonicalValue instanceof DateValue) {
			return parseCompletionTimestampValue(canonicalValue.toString());
		}
		if (canonicalValue instanceof NumberValue) {
			return parseCompletionTimestampValue(Number(canonicalValue.toString()));
		}

		return parseCompletionTimestampValue(canonicalValue.toString());
	}

	private async moveFileToColumn(
		file: TFile,
		columnProperty: BasesPropertyId,
		columnValue: Value | null,
	): Promise<void> {
		const currentEntry = this.data.data.find((entry) => entry.file.path === file.path);
		const currentValue = currentEntry?.getValue(columnProperty) ?? null;
		if (this.encodeValue(currentValue) === this.encodeValue(columnValue)) {
			return;
		}

		const propertyName = parsePropertyId(columnProperty).name;
		try {
			await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
				const mutableFrontmatter = frontmatter as Record<string, unknown>;
				this.applyValueToFrontmatter(mutableFrontmatter, propertyName, columnValue);
			});
		} catch (error) {
			console.error("Failed to move card in Bases board view", error);
			new Notice("Could not update the card property for that move.");
		}
	}

	private async createCardInColumn(
		columnProperty: BasesPropertyId,
		column: BoardColumn,
	): Promise<void> {
		const title = this.draftTitles.get(column.storageKey)?.trim();
		if (!title) {
			new Notice("Enter a title before creating a new card.");
			return;
		}

		const propertyName = parsePropertyId(columnProperty).name;
		const filterAssignments = this.getFrontmatterPrefillAssignmentsForNewCard();
		const quickFilterState = this.getQuickFilterState(this.getEditableProperties(), columnProperty);
		const folderPath = this.getNewCardFolderPath();
		try {
			const applyFrontmatter = (frontmatter: Record<string, unknown>): void => {
				const mutableFrontmatter = frontmatter as Record<string, unknown>;
				this.applyFrontmatterPrefillAssignments(mutableFrontmatter, filterAssignments);
				this.applyQuickFilterPrefill(mutableFrontmatter, quickFilterState);
				this.applyValueToFrontmatter(mutableFrontmatter, propertyName, column.value);
			};

			await this.createCardFile(folderPath, title, applyFrontmatter);
			this.draftTitles.delete(column.storageKey);
			this.openComposers.delete(column.storageKey);
			this.onDataUpdated();
		} catch (error) {
			console.error("Failed to create card in Bases board view", error);
			new Notice("Could not create a new card for this column.");
		}
	}

	private async createCardFile(
		folderPath: string | null,
		title: string,
		applyFrontmatter: (frontmatter: Record<string, unknown>) => void,
	): Promise<void> {
		if (folderPath) {
			await this.ensureFolderExists(folderPath);
		}
		const notePath = buildAvailableMarkdownPath(title, folderPath, (path) =>
			Boolean(this.app.vault.getAbstractFileByPath(path)),
		);
		const file = await this.app.vault.create(notePath, "");
		await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
			applyFrontmatter(frontmatter as Record<string, unknown>);
		});
	}

	private async ensureFolderExists(folderPath: string): Promise<void> {
		const normalizedFolderPath = normalizePath(folderPath);
		if (!normalizedFolderPath) {
			return;
		}

		if (this.app.vault.getFolderByPath(normalizedFolderPath)) {
			return;
		}

		const pathParts = normalizedFolderPath.split("/").filter((part) => part.length > 0);
		let currentPath = "";
		for (const pathPart of pathParts) {
			currentPath = currentPath ? `${currentPath}/${pathPart}` : pathPart;
			if (this.app.vault.getFolderByPath(currentPath)) {
				continue;
			}
			await this.app.vault.createFolder(currentPath);
		}
	}



	private getNewCardFolderPath(): string | null {
		const folderCandidates = this.getActiveFiltersForPrefill()
			.map((filter) => extractNewFileFolderPath(filter))
			.filter((value): value is string => Boolean(value));
		if (folderCandidates.length > 0) {
			folderCandidates.sort((left, right) => right.length - left.length || left.localeCompare(right));
			return folderCandidates[0] ?? null;
		}

		return inferSharedFolderPath(this.data.data.map((entry) => entry.file.path));
	}

	private getFrontmatterPrefillAssignmentsForNewCard(): Record<string, unknown> {
		const assignments: Record<string, unknown> = {};
		for (const filter of this.getActiveFiltersForPrefill()) {
			for (const [propertyName, value] of Object.entries(
				extractFrontmatterPrefillAssignments(filter),
			)) {
				const resolvedPropertyName = this.resolveFrontmatterPropertyName(propertyName);
				if (!resolvedPropertyName) {
					continue;
				}
				assignments[resolvedPropertyName] = value;
			}
		}
		return assignments;
	}

	private getActiveFiltersForPrefill(): unknown[] {
		const collectedFilters: unknown[] = [];
		const seenObjects = new Set<object>();
		const seenStrings = new Set<string>();
		const filterKeys = new Set(["filter", "filters", "where", "baseFilters", "viewFilters"]);
		const recurseKeys = ["base", "view", "config", "raw", "state", "baseConfig", "viewConfig", "query", "filter", "filters", "where"];
		const looksLikeFilterExpression = (candidate: string): boolean => {
			const trimmedCandidate = candidate.trim();
			if (!trimmedCandidate) {
				return false;
			}
			return /(?:^|\b)(?:file\.(?:path|folder)|note\.|prop(?:erty)?\(|contains\(|includes\(|.+\.contains\(|.+\s*(?:===|==|=)\s*.+)/i.test(
				trimmedCandidate,
			);
		};
		const collectFilter = (candidate: unknown): void => {
			if (!candidate) {
				return;
			}
			if (typeof candidate === "string") {
				const trimmedCandidate = candidate.trim();
				if (!looksLikeFilterExpression(trimmedCandidate) || seenStrings.has(trimmedCandidate)) {
					return;
				}
				seenStrings.add(trimmedCandidate);
				collectedFilters.push(trimmedCandidate);
				return;
			}
			if (typeof candidate !== "object" || seenObjects.has(candidate)) {
				return;
			}
			seenObjects.add(candidate);
			collectedFilters.push(candidate);
		};
		const scanForFilters = (root: unknown, remainingDepth: number): void => {
			if (!root || remainingDepth < 0) {
				return;
			}
			if (typeof root === "string") {
				collectFilter(root);
				return;
			}
			if (typeof root !== "object") {
				return;
			}
			if (Array.isArray(root)) {
				for (const item of root) {
					scanForFilters(item, remainingDepth - 1);
				}
				return;
			}

			const record = root as Record<string, unknown>;
			for (const [key, value] of Object.entries(record)) {
				if (filterKeys.has(key)) {
					collectFilter(value);
				}
				if (recurseKeys.includes(key) || typeof value === "string") {
					scanForFilters(value, remainingDepth - 1);
				}
			}
		};

		collectFilter(this.config.get("filters"));
		collectFilter(this.config.get("where"));
		scanForFilters(this.config as unknown, 3);
		scanForFilters(this.controller as unknown, 5);
		return collectedFilters;
	}

	private resolveFrontmatterPropertyName(candidateName: string): string | null {
		const trimmedCandidateName = candidateName.trim();
		if (!trimmedCandidateName || /^file\./i.test(trimmedCandidateName)) {
			return null;
		}

		const normalizedCandidateName = normalizePropertyName(trimmedCandidateName);
		for (const propertyId of this.allProperties) {
			if (parsePropertyId(propertyId).type !== "note") {
				continue;
			}

			const propertyName = parsePropertyId(propertyId).name;
			const displayName = this.config.getDisplayName(propertyId);
			if (matchesConfiguredPropertyName(propertyName, displayName, [normalizedCandidateName])) {
				return propertyName;
			}
		}

		return trimmedCandidateName;
	}

	private applyFrontmatterPrefillAssignments(
		frontmatter: Record<string, unknown>,
		assignments: Record<string, unknown>,
	): void {
		for (const [propertyName, value] of Object.entries(assignments)) {
			frontmatter[propertyName] = value;
		}
	}

	private applyQuickFilterPrefill(
		frontmatter: Record<string, unknown>,
		quickFilterState: QuickFilterState,
	): void {
		if (!quickFilterState.propertyId || !quickFilterState.selectedStorageKey) {
			return;
		}

		const propertyName = parsePropertyId(quickFilterState.propertyId).name;
		this.applyValueToFrontmatter(
			frontmatter,
			propertyName,
			this.decodeStoredValue(quickFilterState.selectedStorageKey),
		);
	}

	private applyValueToFrontmatter(
		frontmatter: Record<string, unknown>,
		propertyName: string,
		value: Value | null,
	): void {
		const canonicalValue = this.getCanonicalValue(value);
		if (!canonicalValue) {
			delete frontmatter[propertyName];
			return;
		}

		frontmatter[propertyName] = this.valueToFrontmatter(canonicalValue);
	}

	private valueToFrontmatter(value: Value): unknown {
		if (value instanceof NullValue) {
			return null;
		}
		if (value instanceof BooleanValue) {
			return value.toString() === "true";
		}
		if (value instanceof NumberValue) {
			return Number(value.toString());
		}
		if (value instanceof ListValue) {
			const values: unknown[] = [];
			for (let index = 0; index < value.length(); index += 1) {
				const item = value.get(index);
				if (item instanceof NullValue) {
					continue;
				}
				values.push(this.valueToFrontmatter(item));
			}
			return values;
		}
		return value.toString();
	}

	private closeComposer(columnKey: string): void {
		this.openComposers.delete(columnKey);
		this.draftTitles.delete(columnKey);
		this.onDataUpdated();
	}

	private renderEmptyState(message: string): void {
		const emptyStateEl = this.containerEl.createDiv("bases-board-view__empty");
		emptyStateEl.createEl("p", { text: message });
	}
}

export function createBoardViewOptions(config: BasesViewConfig): BasesAllOptions[] {
	const selectedColumnProperty = config.getAsPropertyId(COLUMN_PROPERTY_KEY);
	return [
		{
			type: "property",
			key: COLUMN_PROPERTY_KEY,
			displayName: "Column property",
			placeholder: "Choose a note property",
			filter: (propertyId) => parsePropertyId(propertyId).type === "note",
		},
		{
			type: "property",
			key: QUICK_FILTER_PROPERTY_KEY,
			displayName: "Quick filter property",
			placeholder: "Optional quick filter property",
			filter: (propertyId) => {
				return parsePropertyId(propertyId).type === "note" && propertyId !== selectedColumnProperty;
			},
		},
	];
}

































