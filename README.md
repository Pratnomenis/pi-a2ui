# pi-a2ui

Fill out forms and review choices inside the [Pi coding agent](https://pi.dev/) terminal. The agent can ask several related questions in one form and use your answers in its next step. For example, you can choose Node versions, operating systems and a test runner before Pi writes a CI workflow.

![A terminal form with Confirm and Cancel buttons and keyboard shortcuts](assets/confirmation.svg)

## Install

Use Node.js 22.19 or later. The tested Pi version is 1.9.1.

```sh
pi install npm:@pratnomenis/pi-a2ui@0.1.0
```

To install the same release from GitHub, use the release tag.

```sh
pi install git:github.com/Pratnomenis/pi-a2ui@v0.1.0
```

Start Pi or run `/reload` in an open session. Enter `/pi-a2ui status` to check that the extension is enabled and the mode is `tui`.

## Try a form without a model

1. Enter `/a2ui-demo configuration` in Pi.
2. Edit the project name. Press **Tab** to reach **Add CI** and **Space** to toggle it.
3. Move to **Submit** and press **Enter**. The demo prints the `configure` action and your submitted settings.

The demo only displays your choices. Starting any demo clears the other forms and widgets in the current session.

## Ask the agent for a form

With a model configured, try this prompt in Pi.

> Before you write the CI workflow, ask me to choose the Node versions, runner operating systems and coverage settings in a form.

The bundled `a2ui-collaboration` skill helps the agent decide when a form fits the task. To request it directly, start your prompt with `/skill:a2ui-collaboration`.

The agent receives one action per interactive call. Editing a field stays local until you submit. A later step can reopen the form with your edits. **Keep passwords and API keys out of forms.** Pi may retain tool inputs and results in its history. [How the extension handles data](SECURITY.md)

## Keyboard controls

| Key | Action |
| --- | --- |
| Tab / Shift+Tab | Move to the next or previous control |
| Arrow keys | Move within choices or button groups, switch tabs or adjust a slider |
| Enter / Space | Activate a button, select a choice or toggle a checkbox |
| Page Up / Page Down | Scroll a long form or viewer |
| Esc | Close a dialog, leave a viewer or cancel an active form |

The bottom of the screen shows shortcuts for the focused control. A button labeled **Cancel** can send an action defined by the form. Use **Esc** to leave a form without submitting an action.

## Forms and widgets

A widget stays visible while you use the editor. Run `/a2ui-demo dashboard`, then `/a2ui-open dashboard` to scroll through a read-only view. Press **Esc** to return to the widget.

| Command | Purpose |
| --- | --- |
| `/a2ui-demo collaboration` | Try a CI questionnaire and inspect the action sent on submission |
| `/a2ui-demo wizard` | Step through a two-page form |
| `/pi-a2ui status --verbose` | Show active surface IDs, session settings and limits |
| `/a2ui-open <id>` | Open a read-only viewer for a surface |
| `/a2ui-close <id>` | Remove that surface and its stored values |
| `/a2ui-close` | Clear all surfaces in the session |
| `/pi-a2ui disable` | Clear surfaces and disable the extension for this session |
| `/pi-a2ui enable` | Enable the extension again |

## Compatibility

The extension renders A2UI 1.0 with Pi's native terminal controls. Interactive forms require terminal mode. Print, JSON and RPC modes can return text previews. Images, icons, video and audio appear as text. Date and time fields accept typed values.

The terminal catalog uses `urn:pi-a2ui:terminal:1.0`. See the [component support list](catalogs/support.json), [example messages](examples/) and [complete tool input](skills/a2ui-collaboration/clarification.json).

[Contributing](https://github.com/Pratnomenis/pi-a2ui/blob/main/CONTRIBUTING.md) · [Security](SECURITY.md) · [Apache 2.0 license](LICENSE) · [Attributions](NOTICE)
