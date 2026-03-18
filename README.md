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

## Scripts

- `npm run dev`: watch build for local development.
- `npm run build`: create the plugin bundle in `dist/`.
- `npm run typecheck`: run the TypeScript compiler without emitting files.
- `npm test`: run the unit test suite.
- `npm run check`: run typecheck and the unit test suite.
- `npm run deploy -- "C:\Path\To\Vault"`: copy the built plugin into a vault.

## Local Testing In Obsidian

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

This repository is ready for GitHub publication, but it is not published automatically from this environment. Before releasing it publicly, you should:

1. Create the GitHub repository.
2. Add the final author, repository, and homepage metadata you want.
3. Push the source tree and enable the included CI workflow.
4. Decide whether release artifacts should stay in `dist/` only or be copied to the repository root for tagged releases.

## License

MIT. See [LICENSE](LICENSE).

