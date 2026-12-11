# Security policy

## Report a vulnerability

Open the [repository security page](https://github.com/Pratnomenis/pi-a2ui/security). If **Report a vulnerability** is available, use it to send a private report. Otherwise, open a public issue asking the maintainer for a private contact method. Keep all vulnerability details out of that issue.

In the private report, include the affected commit or package version, Pi and Node.js versions, operating system, terminal, steps to reproduce and the impact you observed. A small form with invented values is usually enough. Remove credentials, private paths, session transcripts and terminal recordings before sharing.

The current compatibility baseline is A2UI 1.0, Pi 1.9.1 and Node.js 22.19 or later. If you use another version, include it in the report.

## Using generated forms safely

Treat every form as a request from the agent. Review the labels and values before submitting. A **Confirm** button sends a structured response. Pi handles permission requests separately.

Keep passwords, tokens and private keys out of prompts and forms. An obscured field masks what you type in that control. Another control in the same interactive form can display the underlying value through a shared binding.

- **While editing**, the extension keeps the form's data in memory. Pressing Esc cancels the interaction. Edits can still be present if the agent reopens the form.
- **On submission**, the agent can receive values selected by the form's action. A form that sets `sendDataModel` can also include the redacted data model in result metadata.
- **In previews and results**, the extension redacts bindings marked as obscured and keys that look like credentials before resolving the model. It cannot identify every sensitive value in ordinary fields, labels or literal text.
- **After closing**, `/a2ui-close <id>` removes one surface from memory. Use `/a2ui-close` to clear them all. Pi can retain tool arguments and results independently in session history.

## How the renderer handles input

The extension checks message size and complexity, validates batches against local schemas and rejects unsafe paths and cyclic component graphs. Generated text passes through terminal control filtering. The renderer displays media references as text and does not fetch them, execute generated scripts or run shell commands.

If a form looks suspicious, leave it with Esc and use `/pi-a2ui disable` to clear surfaces and disable the extension for the session.
