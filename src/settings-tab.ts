import { App, PluginSettingTab, Setting } from "obsidian";
import type BasesBoardViewPlugin from "./main";
import {
	formatColumnIconOverrides,
	parseColumnIconOverrides,
	parseDoneColumnValues,
	parsePropertyNames,
} from "./plugin-settings";

export class BasesBoardViewSettingTab extends PluginSettingTab {
	private readonly plugin: BasesBoardViewPlugin;

	constructor(app: App, plugin: BasesBoardViewPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.createEl("h2", { text: "Bases Board View" });
		containerEl.createEl("p", {
			text: "Configure completed states, older-done card visibility, the time source used for that aging rule, display density, width behavior in dense modes, column icons, and how link-heavy card properties should be presented.",
		});

		new Setting(containerEl)
			.setName("Display density")
			.setDesc(
				"Choose how compact cards and badges should look. Super compact abbreviates badges to their first letter and shows the full value on hover.",
			)
			.addDropdown((component) => {
				component.addOption("default", "Default");
				component.addOption("compact", "Compact");
				component.addOption("super-compact", "Super compact");
				component.setValue(this.plugin.settings.cardDisplayDensity);
				component.onChange(async (value) => {
					this.plugin.settings.cardDisplayDensity = value as typeof this.plugin.settings.cardDisplayDensity;
					await this.plugin.saveSettings();
				});
			});

		const columnWidthSetting = new Setting(containerEl)
			.setName("Column width")
			.setDesc("Adjust the width of board columns in pixels (180–600).")
			.addSlider((component) => {
				component.setLimits(180, 600, 10);
				component.setValue(this.plugin.settings.columnWidthPx);
				component.setDynamicTooltip();
				component.onChange(async (value) => {
					this.plugin.settings.columnWidthPx = value;
					await this.plugin.saveSettings();
				});
			});
		columnWidthSetting.settingEl.dataset.testid = "column-width";

		new Setting(containerEl)
			.setName("Keep column width in dense modes")
			.setDesc(
				"When enabled, compact and super compact still reduce typography and spacing, but keep the default board column width.",
			)
			.addToggle((component) => {
				component.setValue(this.plugin.settings.preserveColumnWidthInDenseModes);
				component.onChange(async (value) => {
					this.plugin.settings.preserveColumnWidthInDenseModes = value;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Completed column values")
			.setDesc(
				"Case-insensitive column names treated as done states. Use one value per line or separate them with commas.",
			)
			.addTextArea((component) => {
				component.setPlaceholder("Done\nCompleted\nClosed");
				component.setValue(this.plugin.settings.doneColumnValues.join("\n"));
				component.inputEl.rows = 4;
				component.inputEl.cols = 24;
				component.onChange(async (value) => {
					this.plugin.settings.doneColumnValues = parseDoneColumnValues(value);
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Hide older completed cards")
			.setDesc(
				"When enabled, cards in completed columns disappear after the configured number of days based on the selected time source below.",
			)
			.addToggle((component) => {
				component.setValue(this.plugin.settings.hideCompletedCards);
				component.onChange(async (value) => {
					this.plugin.settings.hideCompletedCards = value;
					await this.plugin.saveSettings();
					this.display();
				});
			});

		new Setting(containerEl)
			.setName("Hide after")
			.setDesc("Number of days a completed card remains visible before it is hidden.")
			.addText((component) => {
				component.setPlaceholder("14");
				component.setValue(String(this.plugin.settings.hideCompletedAfterDays));
				component.inputEl.type = "number";
				component.inputEl.min = "1";
				component.inputEl.step = "1";
				component.setDisabled(!this.plugin.settings.hideCompletedCards);
				component.onChange(async (value) => {
					const parsedValue = Number.parseInt(value, 10);
					if (Number.isNaN(parsedValue)) {
						return;
					}

					this.plugin.settings.hideCompletedAfterDays = Math.max(1, parsedValue);
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Completed card age source")
			.setDesc(
				"Choose which timestamp determines when completed cards become old enough to hide.",
			)
			.addDropdown((component) => {
				component.addOption("file-mtime", "Modified time");
				component.addOption("property", "Date property");
				component.setValue(this.plugin.settings.completedCardAgeSource);
				component.setDisabled(!this.plugin.settings.hideCompletedCards);
				component.onChange(async (value) => {
					this.plugin.settings.completedCardAgeSource = value as typeof this.plugin.settings.completedCardAgeSource;
					await this.plugin.saveSettings();
					this.display();
				});
			});

		new Setting(containerEl)
			.setName("Completed card date property")
			.setDesc(
				"Property name or display name to use when the age source is set to Date property. Use a date or datetime property.",
			)
			.addText((component) => {
				component.setPlaceholder("Completed at");
				component.setValue(this.plugin.settings.completedCardAgeProperty);
				component.setDisabled(
					!this.plugin.settings.hideCompletedCards ||
					this.plugin.settings.completedCardAgeSource !== "property",
				);
				component.onChange(async (value) => {
					this.plugin.settings.completedCardAgeProperty = value.trim();
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Column icons")
			.setDesc(
				"Common workflow states already get default icons. Add optional overrides with `Column = icon-name`, or use `none` to suppress a default icon. Example icons: list-todo, clock, pause, play, check, archive, search, rocket, alert-circle.",
			)
			.addTextArea((component) => {
				component.setPlaceholder("ToDo = list-todo\nWaiting = clock\nIn Progress = play\nDone = check");
				component.setValue(formatColumnIconOverrides(this.plugin.settings.columnIconOverrides));
				component.inputEl.rows = 6;
				component.inputEl.cols = 28;
				component.onChange(async (value) => {
					this.plugin.settings.columnIconOverrides = parseColumnIconOverrides(value);
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Link chip properties")
			.setDesc(
				"Property names or display names that should render internal-link values as clickable chips without a field label. Use one per line or separate them with commas.",
			)
			.addTextArea((component) => {
				component.setPlaceholder("Project\nWho");
				component.setValue(this.plugin.settings.linkChipProperties.join("\n"));
				component.inputEl.rows = 4;
				component.inputEl.cols = 24;
				component.onChange(async (value) => {
					this.plugin.settings.linkChipProperties = parsePropertyNames(value);
					await this.plugin.saveSettings();
				});
			});
	}
}
