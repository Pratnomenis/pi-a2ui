# Changelog

## 0.1.0 — 2026-12-12

- Adopted the npm name `@pratnomenis/pi-a2ui` and moved the main Pi command and tool to `pi-a2ui` for side-by-side installation.

- Moved status, diagnostics and session toggles under `/pi-a2ui`. Use `/pi-a2ui status`, `/pi-a2ui status --verbose`, `/pi-a2ui enable` and `/pi-a2ui disable`. The demo, open and close commands remain directly available.

- Replaced Biome with ESLint and Prettier, with both checks enforced by `npm run check`.
- Pinned TypeScript 6.0.3 for ESLint compatibility and made native smoke tests start with a fresh Pi profile.

- Fixed demo wizard continuation and distinct invalid→valid recovery without a model.
- Compact horizontal demo button groups with local arrow navigation, useful narrow Row stacking, visible Tabs focus and control-specific keyboard hints; explicit button weights and other Row layouts remain respected.
- Honest nonblocking widget close/overflow commands, `/a2ui-open` read-only viewers and focused scrollable resize demo; public Pi viewport-input capture prevents host paging interception.
- Regression tests for demo commands, Unicode layouts/read-only boundaries and actual native Pi demo flows.

- Bundled `a2ui-collaboration` skill with on-demand prompt cue, runnable clarification form, real Pi discovery/package tests and bounded configured-model evaluation.

- Model-free native Pi smoke with explicit startup routing, action/cancel, real resize/reload and success/error/abort cleanup checks.
- Read-only Text mirror/relative-list preview redaction after local obscured input; bounded classification survives field replacement until surface disposal.
- Safe rejection of missing explicit preview surfaces and recording destination preservation on failed sanitation.
- Branch-relevant validation pointers and safe structured surface/component diagnostics.
- Deterministic `/a2ui-demo collaboration` from the shared packaged skill asset; sanitized actual terminal recording.
- Mandatory Unix native CI/release gates and evidence-based support matrix; offline local distribution dry run.
- Native Pi 1.9.1 extension with one sequential A2UI tool and deterministic commands.
- Official A2UI 1.0 schemas, terminal catalog, atomic multi-surface state and JSON Pointer bindings.
- Eighteen registered components, including four explicit media/icon text fallbacks.
- Reactive keyboard forms, tab/modal focus, scrolling, Unicode editing and one-shot actions.
- Input/resource/terminal-control defenses, secret redaction and ephemeral session cleanup.
- Real Pi SDK/file-loader tests, official conformance fixtures, package checks and measured benchmarks.
- Documentation, maintenance instructions and manually authorized release workflow.

CI passed on Linux, macOS and Windows with Node 22 and 24 and Pi 1.9.1 and 1.10.0. Native terminal checks ran on Linux and macOS. The public Git installation was tested in an isolated Pi profile.
