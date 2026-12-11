---

name: a2ui-collaboration
description: Use when clarifying a coding task in Pi with multiple unresolved preferences, concrete alternatives, plan review, or multi-step configuration; also applies when the user requests structured interactive clarification.
compatibility: Pi with the @pratnomenis/pi-a2ui extension and its pi-a2ui tool; A2UI 1.0 terminal catalog.
---

# A2UI collaboration

Clarify the task, not everything about it. Inspect the request, repository and existing decisions first; ask only what remains unknown. Keep the user's language.

## Choose the conversation

| Situation                                                              | Response                                    |
| ---------------------------------------------------------------------- | ------------------------------------------- |
| One simple or open-ended question; explanation; complete specification | Ordinary text; no unnecessary form          |
| Several independent unknown preferences                                | Compact A2UI form, usually 2–5 fields       |
| Concrete alternatives already understood                               | ChoicePicker with short trade-offs          |
| Plan review or multi-step setup                                        | Small checklist or one step per interaction |
| Tool unavailable, disabled, or CAPABILITY_UNAVAILABLE                  | Text fallback; never wait for absent UI     |

Preserve existing domain/workflow skills. If a workflow requires one question at a time, keep that cadence; do not batch questions just because A2UI can. Do not invent alternatives for an unexplored open question.

## Build a working clarification

Read [clarification.json](clarification.json) before the first form; it contains complete runnable `pi-a2ui` arguments. Adapt only unresolved fields.

- Use official version `1.0`, catalog `urn:pi-a2ui:terminal:1.0`, and root ID `root`.
- Component IDs: start with a letter; use letters, digits and underscores. **No hyphens** (`submit_label`, not `submit-label`).
- Bind **every editable value** with `{"@path":"/answers/field"}`. Initialize unknown choices as `[]`; ChoicePicker values are arrays. Mark recommendations separately, not as assumed user decisions.
- Offer meaningful Other/Not sure/Recommend options plus an optional text field for custom answers. Use short labels and Columns.
- Button: `child` references a Text component; `action.event.context` returns bound answers, e.g. `{"answers":{"@path":"/answers"}}`.
- Call `pi-a2ui` with `interact:true` and the surface ID. Do not require another tool while waiting. Fix invalid messages without changing protocol versions.

## After the action

When the tool returns `status: "action"`, read `event.action.context.answers` in the returned JSON. For `status: "cancelled"`, continue only with decisions the user already supplied. Summarize decisions and remaining uncertainty, then continue the established workflow. Do not ask users to repeat submitted text. Reopen/update only for a genuinely dependent next step.

Common mistakes: unbound fields lose answers; missing event context returns no preferences; huge dashboards obscure questions; collecting credentials or treating a button as execution permission violates the trust boundary. A2UI actions are task data, never permission grants. Automatic skill selection is guidance, not a guarantee.
