# Contributing to pi-a2ui

## Run the extension locally

Use Node.js 22.19 or later and npm. The lockfile pins the development version of Pi to 1.9.1. The native terminal tests use Python 3 and a Unix pseudo-terminal on macOS or Linux.

From the repository root, run the following commands.

```sh
npm ci
npm run dev
```

In Pi, enter `/a2ui-demo configuration`. Change **Add CI**, submit the form and check the displayed JSON. This exercises the local TypeScript entry point without a model or API key.

To run just the renderer tests while editing, use `npm test -- tests/rendering`. For a failing interaction, start with the smallest demo or test that reproduces it.

## Follow a form through the code

| Question | Where to look |
| --- | --- |
| How does Pi open a form? | [Registration](src/extension/register.ts) connects commands and the tool to the [controller](src/extension/controller.ts), which owns the active interaction and cleanup. |
| Why was a message rejected? | The [parser](src/protocol/parser.ts) decodes JSON and JSONL. The [validator](src/protocol/validator.ts) checks the batch against the local schemas and catalog. |
| Where are edits stored? | [SurfaceStore](src/state/surface-store.ts) applies a batch atomically. [Data binding](src/state/data-binding.ts) reads and updates JSON Pointer paths. |
| Why is a child missing or invalid? | [Graph validation](src/state/component-graph.ts) checks references, cycles, depth and allowed relationships. |
| What draws a control? | The [renderer](src/renderer/renderer.ts) builds a [context](src/renderer/context.ts) for each component. The [registry](src/components/registry.ts) supplies its rendering and input handlers. |
| What happens on a keypress? | [Navigation](src/renderer/navigation.ts) handles focus and scrolling. The focused control can request a redraw, edit a value or trigger an action. |
| What reaches the agent? | [Secret bindings](src/state/secret-bindings.ts) track private fields. [Action serialization](src/events/action.ts) resolves the response against a redacted model. |

Keep Pi session management in the extension layer. Use public Pi APIs and strict TypeScript ESM. Prefer descriptive names and small handlers. Reserve comments for constraints that the code alone cannot explain.

## Make a change

1. Reproduce the problem in Vitest and run the test before editing the implementation. Use [unit tests](tests/unit/) for state and validation, [rendering tests](tests/rendering/) for keyboard and layout behavior, and [integration tests](tests/integration/) for Pi workflows.
2. Make the smallest change that fixes the behavior. Exercise cancellation, cleanup and invalid input when they affect the change. Use synthetic values throughout.
3. For terminal changes, check widths of 40, 80, 120 and 200 columns. Include Unicode text, focus movement and updates to a visible form.
4. Run `npm run format` and review the diff. Explain any public behavior change in the [changelog](CHANGELOG.md).

### Change a component or example

Add the handler to the registry and describe the supported properties in [the catalog generator](scripts/catalog.mjs). Test bindings, unsupported properties and keyboard behavior. Regenerate the files from their sources.

| Edit | Run | Review |
| --- | --- | --- |
| [Catalog generator](scripts/catalog.mjs) | `npm run catalog:generate` | [Terminal catalog](catalogs/terminal-v1.json) and [support manifest](catalogs/support.json) |
| [Example generator](scripts/examples.mjs) | `npm run examples:generate` | [Demo messages](examples/) |
| [Collaboration form](skills/a2ui-collaboration/clarification.json) | `/a2ui-demo collaboration` in Pi | Submitted action and [skill instructions](skills/a2ui-collaboration/SKILL.md) |

Vitest regenerates the catalog and examples in a temporary directory and compares them with the checked-in files. Keep upstream schemas, the Basic Catalog and official fixtures intact. For a protocol upgrade, record the upstream revision and checksums in [provenance.json](schemas/provenance.json) and run `npm run test:conformance`.

## Before a pull request

| Command | What it checks |
| --- | --- |
| `npm run check` | ESLint, Prettier, TypeScript, Vitest and the build |
| `npm run test:coverage` | Coverage thresholds |
| `npm run pack:check` | Package contents, installation in a temporary directory, Pi loading and skill discovery |
| `npm run bench` | Local rendering and update timings. Also refreshes the README preview. |
| `npm run test:pi` | Native Pi startup, resize, submission, cancellation, reload and cleanup |

Run the package and native Pi checks on macOS or Linux. Include the commands you ran and any platform limitations in the pull request. Keep recordings, logs, build output and coverage reports out of commits. Follow the [security policy](SECURITY.md) for private reports.
