# Test Vault

This vault is a repeatable fixture for local plugin testing.

## Intended Base Setup

1. Open this folder as an Obsidian vault.
2. Enable the core `Bases` plugin.
3. Enable the community plugin `Bases Board View` after running `npm run build:test-vault` from the repository root.
4. Create a Base that targets the notes in `ToDos Database/`.
5. Add a filter equivalent to `file.path.contains("ToDos Database/")`.
6. Show the properties `Project`, `Who`, `Next Steps`, `Done`, and `Status`.
7. Switch the Base layout to `Board`.
8. Set `Columns by` to `Status`.
9. Set the board quick filter property to `Project`.

## What This Vault Covers

- Mixed single-value and list-value frontmatter for grouping and filtering.
- Internal links for `Project` and `Who` chip rendering.
- Existing and missing internal links.
- Multiple workflow states, including `Done`.
- Notes created in `ToDos Database/` when the Base filter scopes files to that folder.

## Fast Loop

From the repository root:

- `npm run build:test-vault`

That rebuilds the plugin and deploys it into this vault's `.obsidian/plugins/bases-board-view/` folder.
