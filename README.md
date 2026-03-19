# Bases Board View

An Obsidian plugin that adds a Notion-style board view to Bases.

## Features

- Group cards by any editable note property.
- Drag cards between columns to update frontmatter.
- Create new cards from the bottom of a column with that column value prefilled.
- Re-order columns and keep empty columns visible.
- Mark configured columns as completed and automatically hide older completed cards.
- Add curated icons to columns, with per-column overrides.
- Render selected internal-link properties as clickable chips on cards.

## Project Layout

- `src/main.ts`: plugin bootstrap and view registration.
- `src/board-view.ts`: Obsidian view integration and DOM rendering.
- `src/plugin-settings.ts`: pure settings schema and parsing helpers.
- `src/settings-tab.ts`: Obsidian settings UI.
- `src/board-appearance.ts`: pure icon and chip-display logic.
- `src/completion.ts`: pure completion-aging helpers.
- `src/wikilink.ts`: pure wikilink parsing helpers.
- `tests/`: unit tests for the pure modules.
- `test-vault/`: reproducible Obsidian vault fixture for manual plugin testing.

## Scripts

- `npm run dev`: watch build for local development.
- `npm run build`: create the plugin bundle in `dist/`.
- `npm run typecheck`: run the TypeScript compiler without emitting files.
- `npm test`: run the unit test suite.
- `npm run check`: run typecheck and the unit test suite.
- `npm run deploy -- "C:\Path\To\Vault"`: copy the built plugin into a vault.
- `node scripts/deploy.mjs test-vault`: copy the built plugin into the fixture vault.

## Local Testing In Obsidian

### Fast Fixture Vault

1. Run `npm run build`.
2. Run `node scripts/deploy.mjs test-vault`.
3. Open `test-vault/` as an Obsidian vault.
4. Enable the core `Bases` plugin if Obsidian has not already done so.
5. Confirm the community plugin `Bases Board View` is enabled.
6. Create a Base filtered to `file.path.contains("ToDos Database/")`.
7. Switch the Base layout to `Board`.
8. Pick `Status` for `Columns by`.
9. Set the board quick filter property to `Project`.

The fixture vault includes:

- project and people notes used by internal-link chips
- a missing internal-link example for disabled-chip styling
- cards across `ToDo`, `Waiting`, `In Progress`, and `Done`
- notes stored under `ToDos Database/` for folder-scoped card creation checks

### Manual Vault Deployment

1. Run `npm run build`.
2. Copy the contents of `dist/` into your vault's `.obsidian/plugins/bases-board-view/` folder.
3. Enable the plugin and the core `Bases` plugin in Obsidian.
4. Open a Base and switch its layout to `Board`.
5. Pick the column property from the board toolbar.

## Quality Guardrails

- Pure board behavior lives outside the Obsidian view class where possible.
- The repository includes Node-based tests for parsing, icon resolution, wikilink handling, and completion-aging behavior.
- GitHub Actions runs typecheck, tests, and build on pushes and pull requests via `.github/workflows/ci.yml`.

## Publishing Notes

This repository is published on GitHub, but release artifacts are not published automatically from this environment. Before releasing it publicly beyond source control, you should:

1. Add the final author, repository, and homepage metadata you want.
2. Decide whether release artifacts should stay in `dist/` only or be copied to the repository root for tagged releases.
3. Add any release automation you want for version bumps and packaged plugin uploads.

## License

MIT. See [LICENSE](LICENSE).
