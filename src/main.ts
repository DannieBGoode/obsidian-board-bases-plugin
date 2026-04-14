import { Plugin } from "obsidian";
import {
	BASES_BOARD_VIEW_TYPE,
	BasesBoardView,
	createBoardViewOptions,
} from "./board-view";
import {
	BasesBoardViewSettings,
	normalizeSettings,
} from "./plugin-settings";
import { BasesBoardViewSettingTab } from "./settings-tab";

export default class BasesBoardViewPlugin extends Plugin {
	settings: BasesBoardViewSettings = normalizeSettings(undefined);
	private readonly views = new Set<BasesBoardView>();
	private settingTab: BasesBoardViewSettingTab | null = null;

	async onload(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.applyGlobalCssProperties();

		this.settingTab = new BasesBoardViewSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		const registered = this.registerBasesView(BASES_BOARD_VIEW_TYPE, {
			name: "Board",
			icon: "kanban",
			factory: (controller, containerEl) => {
				return new BasesBoardView(controller, containerEl, this);
			},
			options: createBoardViewOptions,
		});

		if (!registered) {
			console.warn(
				"Bases Board View could not register because Bases is not enabled in this vault.",
			);
		}
	}

	getSettings(): BasesBoardViewSettings {
		return this.settings;
	}

	registerBoardView(view: BasesBoardView): void {
		this.views.add(view);
	}

	unregisterBoardView(view: BasesBoardView): void {
		this.views.delete(view);
	}

	openPluginSettings(): void {
		const settingsManager = (this.app as typeof this.app & {
			setting?: {
				open?: () => void;
				openTabById?: (id: string) => void;
			};
		}).setting;
		settingsManager?.open?.();
		settingsManager?.openTabById?.(this.manifest.id);
		this.settingTab?.display();
	}

	async saveSettings(): Promise<void> {
		this.settings = normalizeSettings(this.settings);
		await this.saveData(this.settings);
		this.applyGlobalCssProperties();
		for (const view of this.views) {
			view.refreshFromPluginSettings();
		}
	}

	private applyGlobalCssProperties(): void {
		document.body.style.setProperty(
			"--bases-board-view-column-width",
			`${this.settings.columnWidthPx}px`,
		);
	}
}
