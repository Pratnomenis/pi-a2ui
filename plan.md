# Project: pi-a2ui

## 1. Role and objective

Act as a senior TypeScript engineer, software architect, terminal UI engineer, QA engineer, and open-source maintainer.

Your objective is to design, implement, test, document, and prepare for distribution a production-ready Pi Coding Agent extension that implements the official A2UI (Agent-to-User Interface) protocol using native terminal UI components.

Project name: `pi-a2ui`.

Start from an empty repository and continue until the project satisfies all acceptance criteria.

Do not stop after creating a project skeleton, architectural proposal, or proof of concept.

The final result must be a working, maintainable, installable extension.

## 2. Primary requirements

The extension must:

- Integrate with Pi Coding Agent (https://pi.dev).
- Implement the official A2UI protocol.
- Render interactive interfaces directly inside the terminal.
- Use the native Pi extension and TUI APIs.
- Support dynamic UI generation by an LLM.
- Support reactive data binding.
- Support interactive forms.
- Support multiple independent UI surfaces.
- Support incremental UI updates.
- Return user interactions to the agent.
- Work with local and remote LLM providers supported by Pi.
- Avoid modifications to Pi source code.
- Be distributed as an npm package.
- Support installation from a local directory and Git repository.
- Be suitable for long-term maintenance.

## 3. Mandatory constraints

Use:

- TypeScript with strict mode.
- Node.js.
- npm.
- ESLint for linting and Prettier for formatting.
- Vitest for unit and integration testing.
- Official Pi extension APIs.
- Official Pi TUI APIs.
- Official A2UI schemas and specifications.

Do not use:

- React.
- Angular.
- Vue.
- Electron.
- Tauri.
- Browser-based rendering.
- WebView.
- Local HTTP servers.
- WebSocket servers.
- External paid services.
- External telemetry services.
- Dynamic execution of LLM-generated JavaScript.
- eval() or new Function().
- Unnecessary runtime dependencies.
- Private or undocumented Pi APIs.

Prefer native Node.js functionality and existing Pi dependencies wherever possible.

Additional dependencies are permitted only when they provide substantial value and their necessity is documented.

The extension must not require its own API key, model provider, or authentication mechanism.

## 4. Phase 0 — Research and compatibility verification

Before writing implementation code, investigate the actual current versions of Pi and A2UI.

Primary sources:

- https://pi.dev
- https://github.com/badlogic/pi-mono
- https://a2ui.org
- https://github.com/a2ui-project/pi-a2ui

Verify repository locations and documentation URLs before relying on them.

Inspect the locally installed Pi version if available.

Determine:

- Current stable Pi version.
- Actual npm package names.
- Supported extension loading mechanisms.
- Extension lifecycle.
- Custom tool registration API.
- Tool execution and cancellation API.
- Custom TUI rendering API.
- Overlay API.
- Widget API.
- Keyboard input API.
- Focus management capabilities.
- Theme API.
- Session lifecycle events.
- Session persistence mechanisms.
- Agent message injection mechanisms.
- Tool result rendering.
- RPC and non-interactive execution behavior.
- Current stable A2UI protocol version.
- Official protocol message schemas.
- Official component catalog.
- Data binding semantics.
- Surface lifecycle.
- Client-to-server event semantics.
- Protocol version negotiation requirements, if applicable.

Do not assume that APIs mentioned in this task exist exactly as described.

Inspect official documentation, package type declarations, source code, and official examples.

If the installed Pi version differs from the latest version, document the difference and select a supported compatibility baseline.

Pin the A2UI protocol implementation to a specific verified version.

Do not silently mix schemas from different protocol versions.

Create:

- `docs/research.md`
- `docs/compatibility.md`
- `docs/protocol-support.md`
- `docs/architecture.md`
- `IMPLEMENTATION_PLAN.md`
- `AGENTS.md`

Record verified API signatures, source URLs, package versions, relevant commit hashes, limitations, and architectural decisions.

If internet access is unavailable, use locally installed packages and available documentation. Clearly mark unverified information.

Never fabricate API signatures or protocol requirements.

## 5. Phase 1 — Repository initialization

Initialize a Git repository if one does not already exist.

Create a maintainable project structure:

```text
pi-a2ui/
├── src/
│   ├── index.ts
│   ├── extension/
│   │   ├── register.ts
│   │   ├── lifecycle.ts
│   │   ├── commands.ts
│   │   └── capabilities.ts
│   ├── tools/
│   │   ├── render-a2ui.ts
│   │   ├── update-a2ui.ts
│   │   └── close-a2ui.ts
│   ├── protocol/
│   │   ├── types.ts
│   │   ├── version.ts
│   │   ├── parser.ts
│   │   ├── validator.ts
│   │   ├── dispatcher.ts
│   │   ├── catalog.ts
│   │   └── errors.ts
│   ├── renderer/
│   │   ├── renderer.ts
│   │   ├── component-registry.ts
│   │   ├── component-factory.ts
│   │   ├── render-context.ts
│   │   ├── layout-engine.ts
│   │   ├── focus-manager.ts
│   │   ├── input-manager.ts
│   │   ├── viewport.ts
│   │   └── theme.ts
│   ├── components/
│   │   ├── primitives/
│   │   ├── containers/
│   │   ├── inputs/
│   │   └── overlays/
│   ├── state/
│   │   ├── surface-store.ts
│   │   ├── component-store.ts
│   │   ├── data-model.ts
│   │   ├── data-binding.ts
│   │   └── subscriptions.ts
│   ├── events/
│   │   ├── event-dispatcher.ts
│   │   ├── action-handler.ts
│   │   └── event-serializer.ts
│   ├── security/
│   │   ├── limits.ts
│   │   └── sanitization.ts
│   ├── config/
│   │   ├── defaults.ts
│   │   └── configuration.ts
│   └── utils/
├── schemas/
├── catalogs/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── conformance/
│   ├── rendering/
│   ├── fixtures/
│   └── helpers/
├── examples/
├── docs/
│   └── adr/
├── scripts/
├── .github/
│   └── workflows/
├── package.json
├── package-lock.json
├── tsconfig.json
├── eslint.config.mjs
├── .prettierrc.json
├── vitest.config.ts
├── AGENTS.md
├── IMPLEMENTATION_PLAN.md
├── README.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── LICENSE
└── .gitignore
```

This structure is a starting point, not an inflexible requirement.

Adjust it based on verified APIs and implementation needs.

Avoid unnecessary abstractions, empty directories, placeholder classes, and one-line wrapper modules.

Configure TypeScript strictness, including appropriate checks for unchecked indexed access and optional properties.

Use ESM if required by the supported Pi runtime.

Configure npm scripts:

- `npm run dev`
- `npm run build`
- `npm run lint`
- `npm run format`
- `npm run typecheck`
- `npm run test`
- `npm run test:watch`
- `npm run test:coverage`
- `npm run check`
- `npm run test:integration`
- `npm run test:conformance`
- `npm run pack:check`

Adapt scripts to the actual Pi extension packaging requirements.

The development workflow must not require unnecessary compilation if Pi supports direct TypeScript extension loading.

## 6. Phase 2 — Architectural boundaries

Separate the implementation into five independent layers.

### Layer A — Pi adapter

Responsible for:

- Extension registration.
- Pi lifecycle integration.
- Tool registration.
- Opening and closing terminal UI.
- Returning results to the agent.
- Session integration.
- Cancellation.
- Capability detection.

Only this layer should depend directly on Pi-specific APIs, except where the terminal rendering adapter requires them.

### Layer B — A2UI protocol engine

Responsible for:

- Protocol parsing.
- Schema validation.
- Version handling.
- Message dispatch.
- Component catalog validation.
- Protocol errors.
- Protocol message serialization.

This layer must not depend on Pi or terminal rendering.

### Layer C — State engine

Responsible for:

- Surface state.
- Component trees.
- Data models.
- Data binding.
- Incremental updates.
- State subscriptions.
- Resource cleanup.

This layer must be independently testable.

### Layer D — Terminal renderer

Responsible for:

- Component rendering.
- Layout.
- Focus.
- Keyboard navigation.
- Terminal resizing.
- Theme adaptation.
- Viewport and scrolling.
- Interactive input.

### Layer E — Interaction bridge

Responsible for:

- Collecting user actions.
- Resolving action context.
- Serializing A2UI client events.
- Returning events to the Pi agent.
- Managing interaction completion and cancellation.

Dependencies must flow in predictable directions.

The protocol engine must not import the Pi adapter.

The state engine must not import terminal components.

Avoid circular dependencies.

Use dependency injection only where it simplifies testing or adapter replacement.

## 7. Phase 3 — A2UI protocol implementation

Implement the official selected A2UI protocol version.

Do not invent a replacement protocol.

Vendor or reference official schemas in a reproducible manner, subject to their license.

Document schema provenance.

Implement all mandatory protocol message types required by the selected version.

Support the official equivalents of:

- Surface creation.
- Component definition and updates.
- Data model updates.
- Rendering initiation.
- Surface deletion.
- User action events.
- Error events, where defined.

Use the exact message names and payload structures from the verified specification.

Implement:

- JSON parsing.
- Runtime schema validation.
- Protocol version validation.
- Component reference validation.
- Component catalog validation.
- Duplicate ID detection.
- Circular reference detection.
- Invalid parent-child relationship detection.
- Missing component detection.
- Unknown component handling.
- Structured protocol errors.
- Resource limit enforcement.

Support incremental message processing where defined by the protocol.

If the selected protocol supports streamed JSON messages, handle arbitrary chunk boundaries correctly.

Do not confuse incomplete transport chunks with invalid JSON messages.

Ensure malformed messages cannot partially corrupt existing state.

Apply updates atomically where possible.

Keep protocol-specific implementation isolated so that a future protocol version can be introduced without rewriting the renderer.

Create conformance tests using official examples and fixtures.

## 8. Phase 4 — Surface management

Implement a surface manager.

Each surface must have independent:

- Surface ID.
- Component definitions.
- Root component.
- Data model.
- Rendering state.
- Focus state.
- Interaction state.
- Lifecycle state.

Support multiple surfaces without state leakage.

Implement the following internal lifecycle states, adapting them to verified protocol semantics:

- Created.
- Ready.
- Rendering.
- Waiting for interaction.
- Completed.
- Cancelled.
- Failed.
- Disposed.

Handle:

- Surface creation.
- Incremental updates.
- Component replacement.
- Surface removal.
- Session termination.
- User cancellation.
- Agent cancellation.
- Extension shutdown.
- Renderer failure.

Do not require all surfaces to be visible simultaneously.

If Pi supports only one active interactive overlay, implement a predictable queue or surface activation mechanism.

Document this limitation.

Ensure all subscriptions, callbacks, promises, and temporary resources are released when a surface is disposed.

## 9. Phase 5 — Reactive data binding

Implement official A2UI data binding semantics.

Support:

- Literal values.
- Data model references.
- Nested paths.
- Objects.
- Arrays.
- Boolean values.
- Numeric values.
- String values.
- Null values.
- Missing values.
- Dynamic list bindings.
- Context-relative bindings, if supported.
- User input updating the data model.
- External data model updates refreshing the UI.

Use official path semantics.

Do not introduce incompatible path syntax.

Avoid unsafe object traversal.

Protect against prototype pollution, including dangerous property names and unsafe assignments.

Prevent infinite update loops.

Batch related state updates where appropriate.

Only invalidate affected rendering state when practical.

Do not re-render the entire interface on every keystroke unless the Pi rendering model makes it necessary.

Preserve focus, cursor position, selection, and scroll position during compatible incremental updates.

Test nested data binding, missing paths, array changes, component removal, and repeated updates.

## 10. Phase 6 — Component registry

Implement a component registry that maps A2UI component definitions to terminal-compatible renderers.

The registry must allow new components to be added without modifying the central rendering engine.

Each component implementation should define:

- Supported component type.
- Property validation.
- Data binding behavior.
- Rendering behavior.
- Layout requirements.
- Focus behavior.
- Keyboard behavior.
- Event behavior.
- Cleanup behavior.

Use a shared rendering context.

Avoid a single large switch statement containing all component implementation logic.

Create a terminal-specific A2UI component catalog using the official catalog extension mechanism, if available.

Advertise only capabilities that are actually implemented.

Do not advertise unsupported components to the LLM.

Maintain a machine-readable component support manifest.

Generate the documentation support matrix from that manifest where practical.

## 11. Phase 7 — Terminal layout engine

Implement a predictable terminal layout engine.

Use Pi's existing layout primitives whenever possible.

Support:

- Vertical layouts.
- Horizontal layouts.
- Nested containers.
- Flexible widths.
- Fixed widths where appropriate.
- Padding.
- Spacing.
- Alignment.
- Borders.
- Text wrapping.
- Truncation.
- Scrolling.
- Terminal resizing.
- Content clipping.

Account for terminal character-cell dimensions.

Correctly handle:

- ANSI escape sequences.
- Unicode.
- Emoji.
- Wide characters.
- Combining characters.
- Ukrainian text.
- CJK characters.
- Long unbroken strings.
- Narrow terminal windows.

Do not calculate visible terminal width using plain JavaScript string length.

Reuse verified Pi width utilities or a justified Unicode-aware implementation.

Ensure rendered lines never exceed the available terminal width.

Test at terminal widths of at least 40, 80, 120, and 200 columns.

Handle smaller terminal dimensions gracefully.

Avoid flickering and unnecessary full-screen redraws.

Respect Pi's rendering lifecycle.

## 12. Phase 8 — Component implementation

Implement components in priority order.

Use the actual names and schemas from the selected official A2UI catalog.

The names below describe required functionality and must be mapped to verified catalog components.

### Priority 1 — Core components

Implement:

- Text.
- Button.
- TextField.
- CheckBox.
- ChoicePicker or equivalent.
- Row.
- Column.
- Divider.
- Card.
- List.

Required behaviors:

Text:

- Multiline rendering.
- Wrapping.
- Supported semantic text styles.
- Dynamic bindings.

Button:

- Focus.
- Disabled state.
- Keyboard activation.
- Action dispatch.
- Visual feedback.

TextField:

- Text editing.
- Cursor navigation.
- Backspace and Delete.
- Home and End.
- Placeholder.
- Password masking where supported.
- Multiline input where supported.
- Data binding.
- Validation feedback.

CheckBox:

- Boolean state.
- Keyboard toggling.
- Reactive updates.
- Disabled state where supported.

ChoicePicker:

- Single selection.
- Multiple selection where supported.
- Keyboard navigation.
- Selection state.
- Data binding.
- Disabled options where supported.

Containers:

- Nested components.
- Dynamic child updates.
- Layout constraints.
- Scroll handling.

### Priority 2 — Extended components

Implement terminal-compatible versions of:

- Tabs.
- Modal.
- Slider.
- Date and time input.
- Icon.
- Image.
- Additional official catalog components that can be represented meaningfully in a terminal.

Use native Pi overlays for modal behavior if supported.

Use existing Pi terminal image capabilities when available.

Provide meaningful text fallbacks for images and icons.

Do not implement a custom image rendering protocol unless necessary.

### Priority 3 — Unsupported multimedia

For components such as audio or video:

- Determine whether meaningful terminal support exists.
- Implement safe textual fallbacks when appropriate.
- Clearly document unsupported functionality.
- Do not automatically execute external applications.
- Do not claim full catalog support.

All advertised components must be fully implemented and tested.

## 13. Phase 9 — Keyboard and focus management

Implement consistent keyboard navigation.

Default behavior should include:

- Tab: next focusable component.
- Shift+Tab: previous focusable component.
- Enter: activate or submit, depending on context.
- Space: toggle or activate.
- Arrow keys: navigate choices and lists.
- Escape: cancel or close the active interaction.
- Home and End: navigate text or lists.
- Page Up and Page Down: scroll where applicable.

Respect existing Pi keyboard shortcuts.

Do not intercept global shortcuts unnecessarily.

Use verified Pi keyboard parsing utilities.

Ensure:

- Deterministic focus order.
- Disabled components are skipped.
- Hidden components are skipped.
- Removed components do not retain focus.
- Focus is restored after closing an overlay.
- Focus is preserved during compatible updates.
- Modal focus does not escape into inactive surfaces.
- Input-specific keyboard handling takes precedence where appropriate.

Mouse support is optional.

The entire extension must remain usable with keyboard input only.

Display concise contextual keyboard hints.

## 14. Phase 10 — Pi extension integration

Implement the Pi extension entry point using verified public APIs.

Register tools that allow the LLM to create and interact with A2UI surfaces.

A possible tool interface is:

- `render_a2ui`
- `update_a2ui`
- `close_a2ui`

The final tool design must be based on the actual Pi execution model and official A2UI message lifecycle.

Prefer a minimal tool interface.

If one protocol-message tool is sufficient, avoid unnecessary separate tools.

The rendering tool must:

1. Receive A2UI protocol messages.
2. Validate all messages.
3. Apply messages to the protocol engine.
4. Create or update the relevant surface.
5. Open the native terminal interface when necessary.
6. Wait for a user action when interaction is required.
7. Return a structured result to the agent.
8. Handle cancellation.
9. Clean up resources.

Use Pi's supported custom UI mechanisms.

Investigate `ctx.ui.custom()` and related APIs, but do not assume their signatures.

Support both:

- Blocking interactions, where the agent waits for user input.
- Non-blocking display or update operations, where supported.

Avoid deadlocks.

In particular, do not design an interaction that requires the agent to execute another tool while its current tool execution is blocked waiting for input.

Document the chosen interaction model and its limitations.

Return control to the agent after each completed interaction.

Support multi-step workflows by allowing the agent to update or reopen an existing surface after receiving a user action.

## 15. Phase 11 — LLM integration and prompting

Create concise agent instructions that explain:

- When A2UI should be used.
- When plain text should be preferred.
- Available component types.
- Available tool operations.
- Required protocol version.
- Supported data binding.
- Action semantics.
- Terminal layout constraints.
- How to handle errors.

Inject instructions using verified Pi extension mechanisms.

Do not replace or override the user's entire system prompt.

Do not force the model to generate UI for every response.

Prefer A2UI for:

- Forms.
- Multiple independent configuration options.
- Interactive selection.
- Approval workflows.
- Structured input.
- Multi-step configuration.
- Interactive summaries where useful.

Prefer ordinary text for:

- Explanations.
- Simple questions.
- Code snippets.
- Small factual answers.
- Cases where UI adds no meaningful benefit.

Minimize additional token consumption.

Do not inject the complete protocol schema into every prompt if a smaller catalog description and tool schema are sufficient.

Provide examples that work with smaller local models.

Handle malformed model output by returning actionable validation errors.

Do not silently rewrite malformed messages into a different protocol.

Do not introduce a separate LLM provider or make independent model requests.

## 16. Phase 12 — User actions and interaction lifecycle

Implement official A2UI client event serialization.

User actions must contain the fields required by the selected protocol.

Resolve action context using the current data model.

Support:

- Button activation.
- Form submission.
- Selection changes where appropriate.
- Cancellation.
- Closing a surface.
- Multi-step interactions.
- Validation errors.

Distinguish local UI events from events that must be returned to the agent.

Do not send a new LLM request for every keystroke.

Input changes should update local state unless the protocol or application explicitly requires an agent event.

Ensure a completed interaction resolves only once.

Handle repeated keypresses safely.

Prevent duplicate submissions.

Never execute arbitrary commands as a direct result of an A2UI action.

An action represents structured data returned to the agent, not executable code.

Use Pi's normal tool execution and permission mechanisms for any subsequent operations.

## 17. Phase 13 — Configuration and commands

Provide documented extension configuration.

Support reasonable options for:

- Extension enabled state.
- Debug logging.
- Maximum active surfaces.
- Maximum components per surface.
- Maximum component nesting depth.
- Maximum message size.
- Maximum data model size.
- Maximum pending messages.
- Maximum visible list items.
- Rendering fallback behavior.
- Interaction timeout, optionally disabled.
- Theme behavior.
- Image rendering behavior.

Use safe defaults.

Investigate Pi's official configuration conventions before selecting a storage location.

Do not modify unrelated user configuration.

Provide four top-level commands:

- `/pi-a2ui` for help, with `status [--verbose]`, `enable` and `disable` subcommands.
- `/a2ui-demo` to run packaged examples.
- `/a2ui-open` to open a scrollable read-only viewer.
- `/a2ui-close` to close surfaces.

Adjust command names to avoid conflicts with existing Pi commands.

The demo command must render a deterministic example without requiring an LLM request.

The status command must show:

- Extension version.
- Detected Pi version.
- Supported A2UI version.
- Enabled state.
- Available component catalog.
- Active surfaces.
- Relevant compatibility warnings.

## 18. Phase 14 — Session persistence and cleanup

Investigate Pi's supported session persistence APIs.

Persist only state that is necessary and safe.

Support restoring non-sensitive surface state where appropriate.

Do not persist:

- Passwords.
- Secret input values.
- Raw credentials.
- Pending promises.
- Callback functions.
- Internal renderer objects.

Do not automatically resume pending submissions after a restart.

Do not replay historical user actions.

Handle:

- New sessions.
- Session switching.
- Session branching, if supported.
- Session restoration.
- Agent interruption.
- Extension reload.
- Pi shutdown.

Ensure surfaces from one session cannot leak into another session.

If safe persistence cannot be implemented using public Pi APIs, use ephemeral state and document the limitation.

## 19. Phase 15 — Security and resilience

Treat every LLM-generated message as untrusted input.

Implement configurable resource limits.

Suggested initial limits:

- 1 MiB maximum message size.
- 500 components per surface.
- 32 levels of component nesting.
- 10 active surfaces.
- 1 MiB maximum data model size.

Review and adjust these defaults based on testing.

Protect against:

- Prototype pollution.
- Circular component graphs.
- Excessive nesting.
- Memory exhaustion.
- Unbounded list rendering.
- Excessive update frequency.
- Malformed JSON.
- Invalid data bindings.
- Invalid Unicode handling.
- Terminal escape sequence injection.
- OSC escape sequence injection.
- Clipboard manipulation through terminal control sequences.
- Unexpected external resource loading.
- Duplicate action dispatch.
- Stale callbacks.
- Use-after-disposal behavior.

Never allow untrusted text to inject arbitrary terminal control sequences.

Use trusted rendering utilities to apply styles.

Do not automatically download external images or resources unless explicitly enabled and safely implemented.

Do not execute shell commands from component definitions.

Do not allow generated UI to impersonate Pi permission prompts.

Make it visually clear that the interface is generated by an agent.

A2UI confirmation buttons must not bypass Pi's existing security and permission model.

Redact sensitive values from logs, error messages, and persisted state.

Implement structured errors with useful messages and stable error codes.

Recover gracefully from invalid input.

An invalid A2UI message must not crash the Pi process.

## 20. Phase 16 — Compatibility and fallback behavior

Detect the capabilities of the current Pi execution environment.

Support:

- Interactive terminal mode.
- Non-interactive mode.
- RPC mode where applicable.
- Environments without custom UI support.
- Terminals without image support.
- Narrow terminals.
- Environments with limited color support.

If interactive rendering is unavailable:

- Render a readable textual representation when appropriate.
- Return a structured capability error when interaction is mandatory.
- Allow the agent to continue using ordinary text.
- Do not wait indefinitely for unavailable keyboard input.

Support macOS and Linux.

Support Windows if the verified Pi baseline supports it and the required APIs behave consistently.

Avoid platform-specific assumptions.

Document tested platforms separately from theoretically supported platforms.

## 21. Phase 17 — Automated testing

Use Vitest.

Do not rely exclusively on mocks.

### Unit tests

Cover:

- Protocol parsing.
- Schema validation.
- Message dispatch.
- Surface lifecycle.
- Component registration.
- Data binding.
- Nested paths.
- Reactive subscriptions.
- Action serialization.
- Layout calculations.
- Unicode width handling.
- Focus navigation.
- Input editing.
- Configuration.
- Sanitization.
- Resource limits.
- Error handling.
- Cleanup.

### Component tests

For every supported component, test:

- Default rendering.
- Dynamic properties.
- Bound properties.
- Narrow terminal rendering.
- Invalid properties.
- Focus behavior where applicable.
- Keyboard behavior where applicable.
- Disabled behavior where applicable.
- Incremental updates.
- Disposal.

### Integration tests

Test complete workflows:

1. Receive a valid A2UI message sequence.
2. Create a surface.
3. Render the component tree.
4. Simulate keyboard input.
5. Update the data model.
6. Submit a user action.
7. Serialize the event.
8. Return the result to the agent adapter.
9. Dispose or retain the surface according to its lifecycle.

Test multi-step workflows.

Test simultaneous surfaces.

Test cancellation during rendering and input.

Test session switching.

Test malformed messages followed by valid messages.

### Protocol conformance tests

Use official A2UI examples and fixtures.

Validate supported incoming messages against official schemas.

Validate outgoing events against official schemas.

Document which official examples require unsupported components.

Do not modify official fixtures to hide implementation failures.

### Rendering tests

Use deterministic terminal output.

Normalize ANSI styling where appropriate.

Test:

- Terminal width.
- Terminal height.
- Wrapping.
- Clipping.
- Scrolling.
- Unicode.
- Nested layouts.
- Resize behavior.

Use snapshots selectively.

Avoid large, unreadable snapshots that conceal regressions.

### Real Pi integration tests

Run the extension inside an actual supported Pi installation.

Verify:

- Extension loading.
- Tool registration.
- Native rendering.
- Keyboard input.
- Tool completion.
- Cancellation.
- Agent continuation.
- Extension shutdown.

Use a pseudo-terminal test harness where practical.

Provide a deterministic demo or fixture-based execution path that does not require paid model access.

If a real model is unavailable, clearly distinguish verified Pi integration from unverified model behavior.

### Security tests

Include malicious and malformed inputs.

Test:

- Prototype pollution.
- Escape sequence injection.
- Oversized payloads.
- Excessive nesting.
- Circular references.
- Invalid actions.
- Duplicate submission.
- Invalid resource URLs.

### Coverage requirements

Target:

- At least 85% line coverage.
- At least 80% branch coverage.
- At least 95% line coverage for protocol validation and security-critical modules.

Do not manipulate coverage exclusions to satisfy thresholds.

Coverage is not a substitute for meaningful behavioral tests.

## 22. Phase 18 — Performance and reliability

Create reproducible performance benchmarks.

Measure:

- Protocol parsing.
- Schema validation.
- Initial surface creation.
- Initial rendering.
- Incremental updates.
- Keyboard input processing.
- Large list rendering.
- Repeated surface creation and disposal.

Use representative surfaces containing:

- 10 components.
- 50 components.
- 100 components.
- 500 components.

Target responsive interaction on ordinary development hardware.

Suggested initial targets:

- Typical keyboard interaction processing below 16 ms.
- Initial rendering of a typical 100-component surface below 100 ms.
- No unbounded memory growth after repeated surface creation and disposal.

Measure actual results and document the environment.

Do not claim performance targets are met without measurements.

Optimize demonstrated bottlenecks rather than introducing premature complexity.

Avoid polling loops and unnecessary background tasks.

## 23. Phase 19 — Examples and demonstration

Create complete runnable examples.

Required examples:

### Example 1 — Simple confirmation

A text message with Confirm and Cancel buttons.

### Example 2 — Project configuration

An interactive form containing:

- Project name.
- Framework selection.
- Version selection.
- Testing framework.
- Styling format.
- Multiple feature checkboxes.
- Submit and Cancel buttons.

### Example 3 — Dynamic data binding

A form where input changes update another component.

### Example 4 — Multi-step wizard

A workflow where the agent receives an action, updates the surface, and displays the next step.

### Example 5 — Dynamic list

A list whose items are generated from a bound array.

### Example 6 — Dashboard

A read-only surface with multiple cards and structured information.

### Example 7 — Extended components

Demonstrate tabs, modal dialogs, sliders, and other supported extended components.

### Example 8 — Error recovery

Demonstrate invalid protocol messages and graceful recovery.

### Example 9 — Terminal resize

Demonstrate responsive layout in narrow and wide terminals.

Each example must include:

- Official A2UI-compatible JSON.
- Expected behavior.
- Instructions for running it.
- Automated tests where practical.

Do not require an LLM to generate example payloads.

## 24. Phase 20 — Documentation

Create a comprehensive README.

Include:

- Project overview.
- Features.
- Screenshots or terminal recordings captured from the actual implementation.
- Installation.
- Local development.
- Pi configuration.
- Usage.
- Example prompts.
- Supported A2UI version.
- Supported Pi versions.
- Component support matrix.
- Keyboard shortcuts.
- Configuration.
- Security model.
- Known limitations.
- Troubleshooting.
- Uninstallation.
- Contributing.
- License.

Additional documentation:

- `docs/architecture.md`
- `docs/research.md`
- `docs/compatibility.md`
- `docs/protocol-support.md`
- `docs/component-development.md`
- `docs/data-binding.md`
- `docs/interaction-lifecycle.md`
- `docs/security.md`
- `docs/testing.md`
- `docs/releasing.md`
- `docs/upgrading-pi.md`
- `docs/upgrading-a2ui.md`
- `docs/troubleshooting.md`

Document how to add a new component from start to finish.

Document how to update official schemas.

Document how to support a new A2UI version.

Document how to update Pi dependencies and verify compatibility.

Create Architecture Decision Records for important architectural choices.

Keep documentation synchronized with implementation.

Do not include installation commands that have not been verified.

## 25. Phase 21 — Packaging and distribution

Prepare the project as an installable Pi extension package.

Verify the official Pi package metadata requirements.

Configure:

- Package name.
- Version.
- Description.
- License.
- Entry points.
- Pi-specific extension metadata.
- Runtime dependencies.
- Peer dependencies where appropriate.
- Supported Node.js versions.
- Published files.

Do not bundle a separate copy of Pi if the official extension architecture expects host-provided packages.

Do not include development caches, secrets, coverage output, or unrelated files in the npm package.

Run `npm pack`.

Inspect the resulting tarball.

Install the tarball into a clean temporary environment.

Verify that Pi can discover and load the packaged extension.

Verify installation from:

- Local directory.
- Local npm tarball.
- Git repository, if supported.

Document the npm installation command using the actual available package name.

Do not claim that the package is published unless publication has actually occurred.

Do not publish to npm or push to a remote repository without explicit user authorization.

## 26. Phase 22 — CI/CD

Create GitHub Actions workflows.

CI must execute:

- npm ci.
- ESLint and Prettier checks.
- TypeScript type checking.
- Unit tests.
- Integration tests.
- Protocol conformance tests.
- Coverage checks.
- Build.
- npm package validation.

Test supported Node.js versions.

Test supported operating systems where practical.

Add compatibility testing for the minimum supported Pi version and the latest supported Pi version.

Do not require paid LLM credentials for CI.

Configure dependency update automation if appropriate.

Create a release workflow supporting:

- Semantic versioning.
- Changelog generation or validation.
- Git tags.
- Package build.
- Package verification.
- GitHub releases.
- Optional npm publication.

Publishing must require explicit configuration and authorization.

Prefer reproducible builds and minimal workflow permissions.

## 27. Phase 23 — Long-term maintenance

Design the project so that future agents and human developers can continue development without access to the original conversation.

Maintain:

- `AGENTS.md`
- `IMPLEMENTATION_PLAN.md`
- `CHANGELOG.md`
- `CONTRIBUTING.md`
- Architecture Decision Records.
- Compatibility documentation.
- Component support manifest.
- Protocol schema provenance.
- Known limitations.
- Test fixtures.

The `AGENTS.md` file must explain:

- Project purpose.
- Architecture.
- Module boundaries.
- Coding conventions.
- Required verification commands.
- How to add components.
- How to update Pi.
- How to update A2UI.
- How to diagnose rendering problems.
- Security requirements.
- Release procedure.
- Definition of done.

Create a maintenance checklist for dependency upgrades.

Keep version-specific protocol logic isolated.

Keep Pi-specific integration isolated.

Avoid unnecessary dependencies on unstable APIs.

Document deprecation policies.

Use semantic versioning for public extension behavior.

Treat breaking protocol or configuration changes explicitly.

Provide migration instructions when required.

## 28. Implementation workflow

Work autonomously through the phases.

Before implementing each phase:

1. Inspect existing code and documentation.
2. Confirm dependencies and APIs.
3. Update `IMPLEMENTATION_PLAN.md`.
4. Identify acceptance criteria.

During implementation:

1. Write production code.
2. Write corresponding tests.
3. Run relevant tests.
4. Fix failures.
5. Update documentation.
6. Record significant decisions.

After each phase:

1. Run lint.
2. Run type checking.
3. Run relevant automated tests.
4. Review architectural boundaries.
5. Update implementation status.
6. Record unresolved issues.

Use Git commits for meaningful verified milestones.

Do not commit secrets or generated caches.

Do not push changes remotely without authorization.

If a phase exposes an incorrect architectural assumption, revise the architecture instead of accumulating workarounds.

Do not request approval for ordinary implementation decisions.

Ask the user only when a decision is genuinely blocking, requires credentials, requires external publication, or introduces a significant irreversible change.

## 29. Context management and resumability

The project may exceed the context window of a local LLM.

Maintain `IMPLEMENTATION_PLAN.md` as the source of truth for implementation progress.

For every phase record:

- Status: pending, in progress, completed, or blocked.
- Relevant files.
- Acceptance criteria.
- Verification commands.
- Test results.
- Remaining issues.
- Dependencies on other phases.

Maintain a concise handoff section containing:

- Current implementation state.
- Last verified milestone.
- Current task.
- Next concrete task.
- Known blockers.
- Commands required to resume work.

Update this information before ending a session or compacting context.

A new agent session must be able to continue by reading:

1. `AGENTS.md`
2. `IMPLEMENTATION_PLAN.md`
3. `docs/architecture.md`
4. Relevant Architecture Decision Records.
5. Current Git status and recent commits.

Do not rely on conversation history as the only source of project knowledge.

## 30. Anti-hallucination and quality rules

These rules are mandatory.

- Never invent Pi APIs.
- Never invent official A2UI message formats.
- Never invent package names or dependency versions.
- Never claim tests passed without running them.
- Never claim an integration works without verifying it.
- Never claim npm publication occurred without publishing.
- Never replace required functionality with pseudocode.
- Never leave placeholder implementations in advertised features.
- Never suppress TypeScript errors merely to make compilation pass.
- Never use `any` to bypass unknown types without a documented justification.
- Never disable tests to obtain a successful test run.
- Never mock away the behavior being tested.
- Never silently ignore protocol validation errors.
- Never claim full A2UI compliance when only a subset is implemented.
- Never modify Pi source code to compensate for extension limitations.
- Never hide unresolved compatibility issues.

Use official source code and type declarations to resolve uncertainty.

If a requested capability is impossible using public Pi APIs, implement the closest safe supported alternative and document the limitation.

## 31. Final acceptance criteria

The project is complete only when all applicable criteria are satisfied.

Functional criteria:

- Pi loads the extension successfully.
- A2UI tools are registered successfully.
- Official supported protocol messages are accepted.
- Invalid messages are rejected safely.
- Core components render correctly.
- Interactive forms work.
- Keyboard navigation works.
- Data binding works.
- Incremental updates work.
- Multiple surfaces are managed safely.
- User actions are returned to the agent.
- The agent can continue after an interaction.
- Cancellation works.
- Terminal resizing works.
- Session cleanup works.
- Non-interactive fallback works.

Quality criteria:

- TypeScript compilation succeeds.
- ESLint and Prettier checks succeed.
- Automated tests pass.
- Coverage thresholds are satisfied.
- Protocol conformance tests pass.
- Security tests pass.
- Real Pi integration is verified.
- No advertised feature contains placeholder code.
- No known critical security issues remain.

Distribution criteria:

- npm package builds successfully.
- npm tarball contents are verified.
- Clean installation is verified.
- Extension loading from the packaged artifact is verified.
- Documentation is complete.
- CI workflows are configured.
- Release procedure is documented.

Maintenance criteria:

- Architecture is documented.
- Compatibility baseline is documented.
- Protocol version is pinned.
- Schema provenance is documented.
- Component extension procedure is documented.
- Upgrade procedures are documented.
- Project can be resumed by another agent without conversation history.

Any unmet criterion must be explicitly reported.

Do not mark the project as fully complete while mandatory criteria remain unmet.

## 32. Final delivery report

After completing implementation, produce a final report containing:

1. Project summary.
2. Implemented architecture.
3. Supported Pi versions.
4. Supported A2UI protocol version.
5. Supported component matrix.
6. Unsupported components and limitations.
7. Installation instructions.
8. Usage examples.
9. Verification commands.
10. Actual test results.
11. Actual coverage results.
12. Performance measurements.
13. Security considerations.
14. Package artifact details.
15. Known issues.
16. Maintenance instructions.
17. Remaining optional improvements.

Include a final acceptance checklist with actual pass, fail, or not verified statuses.

Clearly distinguish implemented, tested, and externally unverified functionality.

## 33. Start execution

Begin with Phase 0.

Inspect the current directory and installed environment.

Verify official Pi and A2UI documentation.

Create the research and implementation tracking documents.

Then proceed through implementation phases without stopping after the planning stage.

Your task is to deliver the working project, not merely describe how it could be implemented.