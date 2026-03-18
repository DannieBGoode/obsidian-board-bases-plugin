# Contributing

## Development

1. Install dependencies with `npm install`.
2. Run `npm run dev` while developing.
3. Use `npm run check` before opening a pull request, then run `npm run build` before cutting a release.

## Testing

- `npm run typecheck` validates the TypeScript project.
- `npm test` runs the Node-based unit tests for the pure board logic.
- `npm run build` produces the Obsidian-ready bundle in `dist/`.

## Scope

Keep pure parsing and decision logic outside of the Obsidian view class whenever possible. That keeps the board behavior testable and reduces regressions when new card or column features are added.

