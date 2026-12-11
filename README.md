# pi-a2ui

**Interactive forms for the Pi coding agent, right in your terminal.** Choose a test runner, configure CI, or review a plan with the keyboard. When you submit a form, Pi receives your choices as structured data and can use them in the next step.

![Terminal confirmation form with Confirm and Cancel buttons](assets/confirmation.svg)

## Install

Requires Node.js 22.19 or later. Tested with Pi 1.9.1.

```sh
pi install git:github.com/Pratnomenis/pi-a2ui
```

Start Pi, or enter `/reload` in an existing session.

## Try your first form

Enter this command in Pi:

```text
/a2ui-demo configuration
```

Change the project name, press **Tab** to move between fields, then focus **Submit** and press **Enter**. The demo shows the `configure` action and the values you submitted. You can try it before configuring a model.

To use a form during a coding task, ask Pi:

> Before you set up CI, show me a form to choose the Node versions, operating systems, and whether to collect coverage.

The bundled `a2ui-collaboration` skill helps the agent decide when a form is useful. To request it explicitly, start your message with `/skill:a2ui-collaboration`.

## Work with forms and widgets

| In Pi | What happens |
| --- | --- |
| `/a2ui-demo collaboration` | Fill out a CI questionnaire and inspect the submitted answers. |
| `/a2ui-demo dashboard` | Display a dashboard while keeping the editor available. |
| `/a2ui-open dashboard` | Open the full dashboard. Scroll with **Page Up** and **Page Down**, then press **Esc** to return. |
| `/a2ui-close dashboard` | Remove the dashboard widget. |

Use `/pi-a2ui` for help or `/pi-a2ui status` to see the session mode and active surfaces.

## A2UI support

The extension renders A2UI 1.0 messages with Pi’s native terminal components. The terminal catalog includes text fields, choices, checkboxes, buttons, lists, tabs, dialogs, sliders and date/time input. Media components have text fallbacks. Interactive forms require terminal mode and keep their state for the current session.

- [Example forms](examples/)
- [Supported terminal components](catalogs/support.json)
- [Contributing](CONTRIBUTING.md)

Licensed under [Apache 2.0](LICENSE). Upstream notices are in [NOTICE](NOTICE).
