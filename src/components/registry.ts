import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import { type ComponentDefinition, isRecord } from "../protocol/types.js";
import type { ComponentHandler, InputOutcome, RenderContext } from "../renderer/context.js";
import { border, horizontal, lines, vertical } from "../renderer/layout.js";
import { asBoolean, asText } from "../state/data-binding.js";

export class ComponentRegistry {
  private handlers = new Map<string, ComponentHandler>();
  register(name: string, handler: ComponentHandler): void {
    if (this.handlers.has(name)) throw new Error("Duplicate component renderer");
    this.handlers.set(name, handler);
  }
  get(name: string): ComponentHandler {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error("Unsupported component renderer");
    return handler;
  }
  names(): string[] {
    return [...this.handlers.keys()];
  }
}
function layout(component: ComponentDefinition, context: RenderContext, horizontalLayout: boolean) {
  const children = context.children(component.children);
  const count = children.length;
  const gap = count > 1 ? 1 : 0;
  const stacked = !horizontalLayout || context.width < 24 * count;
  const groupButtons = (frame: ReturnType<typeof vertical>) => {
    if (component.component !== "Row") return frame;
    return {
      ...frame,
      targets: frame.targets.map((target) =>
        target.component.component === "Button" &&
        children.some((child) => child.id === target.component.id && child.scope === target.scope)
          ? {
              ...target,
              navigation: {
                group: context.key,
                direction: stacked ? ("vertical" as const) : ("horizontal" as const),
              },
            }
          : target,
      ),
    };
  };
  if (stacked)
    return groupButtons(
      vertical(
        children.map((child) =>
          context.child(child.id, { scope: child.scope, index: child.index }),
        ),
      ),
    );
  const available = context.width - gap * Math.max(0, count - 1);
  const weights = children.map((child) =>
    Number(context.surface.components.get(child.id)?.weight ?? 1),
  );
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const widths = weights.map((weight) => Math.max(1, Math.floor((available * weight) / sum)));
  if (widths.length)
    widths[widths.length - 1] =
      (widths[widths.length - 1] ?? 1) + available - widths.reduce((a, b) => a + b, 0);
  const frames = children.map((child, index) =>
    context.child(child.id, {
      width: widths[index] ?? context.width,
      scope: child.scope,
      index: child.index,
    }),
  );
  const compact =
    component.component === "Row" &&
    children.every((child) => {
      const definition = context.surface.components.get(child.id);
      return definition?.component === "Button" && definition.weight === undefined;
    });
  const rowWidths = compact
    ? frames.map((frame) =>
        frame.lines.reduce((width, line) => Math.max(width, visibleWidth(line)), 1),
      )
    : widths;
  return groupButtons(horizontal(frames, rowWidths, gap, component.align));
}
function field(
  component: ComponentDefinition,
  context: RenderContext,
  errors = context.errors(component),
) {
  context.control.text.sync(context.text(component.value));
  const content = context.control.text.render(
    context.width,
    context.focused,
    component.variant === "obscured",
    context.text(component.placeholder),
  );
  return context.target(
    vertical([
      lines(label(component, context), context.width),
      { lines: content, targets: [] },
      lines(
        isRecord(component["@accessibility"])
          ? context.text(component["@accessibility"].description)
          : "",
        context.width,
      ),
      lines(errors.join("; "), context.width),
    ]),
    component,
  );
}
function label(
  component: ComponentDefinition,
  context: RenderContext,
  inferred: unknown = component.label,
): string {
  const attrs = component["@accessibility"];
  return context.text(isRecord(attrs) ? (attrs.label ?? inferred) : inferred);
}
function inputField(
  component: ComponentDefinition,
  data: string,
  context: RenderContext,
): InputOutcome | undefined {
  context.control.text.sync(context.text(component.value));
  const before = context.control.text.value;
  if (!context.control.text.input(data, component.variant === "longText")) return;
  const value = context.control.text.value;
  return value === before ? { kind: "redraw" } : { kind: "edit", value };
}
function dateField(component: ComponentDefinition, context: RenderContext) {
  const errors = context.errors(component);
  const input = asText(context.value(component.value));
  const date = component.enableDate === true;
  const time = component.enableTime === true;
  const datePart = input.slice(0, 10);
  const parsedDate = Date.parse(datePart);
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(datePart) &&
    Number.isFinite(parsedDate) &&
    new Date(parsedDate).toISOString().slice(0, 10) === datePart;
  const valid =
    !input ||
    (date && time
      ? validDate && Number.isFinite(Date.parse(input))
      : date
        ? input.length === 10 && validDate
        : !time || /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(input));
  const min = asText(context.value(component.min));
  const max = asText(context.value(component.max));
  if (!valid || (min && input < min) || (max && input > max))
    errors.push("Invalid date/time or outside allowed range");
  return field(component, context, errors);
}
function options(
  component: ComponentDefinition,
  context: RenderContext,
): Record<string, unknown>[] {
  return (Array.isArray(component.options) ? component.options : [])
    .filter(isRecord)
    .filter((option) =>
      context
        .text(option.label)
        .toLocaleLowerCase()
        .includes(context.control.filter.toLocaleLowerCase()),
    )
    .slice(0, context.maxListItems);
}
export function defaultRegistry(): ComponentRegistry {
  const registry = new ComponentRegistry();
  registry.register("Text", {
    render: (component, context) =>
      lines(
        context.style(
          component.variant === "caption" ? "dim" : "text",
          context.text(component.text),
        ),
        context.width,
      ),
  });
  for (const name of ["Image", "Video", "AudioPlayer"])
    registry.register(name, {
      render: (component, context) =>
        lines(
          `[${name}: ${context.text(component.description) || context.text(component.url)} · no external loading]`,
          context.width,
        ),
    });
  registry.register("Icon", {
    render: (component, context) =>
      lines(
        `[${isRecord(component.name) && "svgPath" in component.name ? "custom icon" : context.text(component.name)}]`,
        context.width,
      ),
  });
  registry.register("Divider", {
    render: (component, context) =>
      lines(component.axis === "vertical" ? "│" : "─".repeat(context.width), context.width),
  });
  registry.register("Column", {
    render: (component, context) => layout(component, context, false),
  });
  registry.register("Row", { render: (component, context) => layout(component, context, true) });
  registry.register("List", {
    render: (component, context) =>
      layout(component, context, component.direction === "horizontal"),
  });
  registry.register("Card", {
    render: (component, context) =>
      border(
        context.child(String(component.child), {
          width: context.width >= 4 ? context.width - 2 : context.width,
        }),
        context.width,
      ),
  });
  registry.register("Button", {
    render: (component, context) => {
      const child = context.child(String(component.child), {
        width: Math.max(1, context.width - 4),
      });
      const errors = context.errors(component);
      const content = lines(
        `${context.focused ? ">" : " "}[ ${label(component, context, child.lines.join(" "))} ]${errors.length ? " (disabled)" : ""}`,
        context.width,
      );
      content.lines = content.lines.map((line) =>
        context.style(context.focused ? "accent" : "text", line),
      );
      return vertical([
        errors.length ? content : context.target(content, component),
        lines(errors.join("; "), context.width),
      ]);
    },
    hint: () => "Enter/Space act",
    input: (_component, data) =>
      matchesKey(data, Key.enter) || matchesKey(data, Key.space) ? { kind: "action" } : undefined,
  });
  const fieldHint = (component: ComponentDefinition) =>
    `←/→ cursor · Type to edit${component.variant === "longText" ? " · Enter newline" : ""}`;
  registry.register("TextField", { render: field, hint: fieldHint, input: inputField });
  registry.register("CheckBox", {
    render: (component, context) =>
      context.target(
        vertical([
          lines(
            `${context.focused ? ">" : " "}[${asBoolean(context.value(component.value)) ? "x" : " "}] ${label(component, context)}`,
            context.width,
          ),
          lines(context.errors(component).join("; "), context.width),
        ]),
        component,
      ),
    hint: () => "Enter/Space toggle",
    input: (component, data, context) =>
      matchesKey(data, Key.space) || matchesKey(data, Key.enter)
        ? { kind: "edit", value: !asBoolean(context.value(component.value)) }
        : undefined,
  });
  registry.register("ChoicePicker", {
    render: (component, context) => {
      const visibleOptions = options(component, context);
      context.control.choice = Math.max(
        0,
        Math.min(context.control.choice, visibleOptions.length - 1),
      );
      const value = context.value(component.value);
      const selected = Array.isArray(value) ? value : [];
      return context.target(
        vertical([
          lines(label(component, context), context.width),
          lines(component.filterable ? `Filter: ${context.control.filter}` : "", context.width),
          ...visibleOptions.map((option, index) =>
            lines(
              `${context.focused && context.control.choice === index ? ">" : " "}[${selected.includes(option.value) ? "x" : " "}] ${context.text(option.label)}`,
              context.width,
            ),
          ),
          lines(context.errors(component).join("; "), context.width),
        ]),
        component,
      );
    },
    hint: () => "↑/↓ choices · Enter/Space select",
    input: (component, data, context) => {
      const visibleOptions = options(component, context);
      const state = context.control;
      if (matchesKey(data, Key.up) || matchesKey(data, Key.left))
        state.choice = Math.max(0, state.choice - 1);
      else if (matchesKey(data, Key.down) || matchesKey(data, Key.right))
        state.choice = Math.min(visibleOptions.length - 1, state.choice + 1);
      else if (matchesKey(data, Key.home)) state.choice = 0;
      else if (matchesKey(data, Key.end)) state.choice = visibleOptions.length - 1;
      else if (matchesKey(data, Key.enter) || matchesKey(data, Key.space)) {
        const option = visibleOptions[state.choice];
        if (!option) return { kind: "redraw" };
        const current = context.value(component.value);
        const selected = Array.isArray(current) ? current : [];
        return {
          kind: "edit",
          value:
            component.variant === "multipleSelection"
              ? selected.includes(option.value)
                ? selected.filter((value) => value !== option.value)
                : [...selected, option.value]
              : [option.value],
        };
      } else if (component.filterable && matchesKey(data, Key.backspace))
        state.filter = state.filter.slice(0, -1);
      else if (component.filterable && !data.includes("\x1b") && data.charCodeAt(0) >= 32)
        state.filter += context.text(data);
      else return;
      return { kind: "redraw" };
    },
  });
  registry.register("Slider", {
    render: (component, context) =>
      context.target(
        vertical([
          lines(
            `${context.focused ? ">" : " "}${label(component, context)} ${context.text(component.value)} [${component.min ?? 0}…${component.max}]`,
            context.width,
          ),
          lines(context.errors(component).join("; "), context.width),
        ]),
        component,
      ),
    hint: () => "←/→ adjust",
    input: (component, data, context) => {
      const min = Number(component.min ?? 0),
        max = Number(component.max),
        step = (max - min) / Number(component.steps ?? 100),
        current = Number(context.value(component.value) ?? min);
      const up = matchesKey(data, Key.right) || matchesKey(data, Key.up),
        down = matchesKey(data, Key.left) || matchesKey(data, Key.down);
      const home = matchesKey(data, Key.home),
        end = matchesKey(data, Key.end);
      if (!up && !down && !home && !end) return;
      return {
        kind: "edit",
        value: home ? min : end ? max : Math.max(min, Math.min(max, current + (up ? step : -step))),
      };
    },
  });
  registry.register("DateTimeInput", { render: dateField, hint: fieldHint, input: inputField });
  registry.register("Tabs", {
    render: (component, context) => {
      const tabs = (Array.isArray(component.tabs) ? component.tabs : []).filter(isRecord);
      context.control.tab = Math.min(context.control.tab, tabs.length - 1);
      const header = context.target(
        lines(
          tabs
            .map(
              (tab, index) =>
                `${index === context.control.tab ? (context.focused ? ">[" : "[") : " "}${context.text(tab.title)}${index === context.control.tab ? "]" : " "}`,
            )
            .join(" │ "),
          context.width,
        ),
        component,
      );
      return vertical([header, context.child(String(tabs[context.control.tab]?.child ?? ""))]);
    },
    hint: () => "←/→ tabs",
    input: (component, data, context) => {
      const count = Array.isArray(component.tabs) ? component.tabs.length : 1;
      const previous = matchesKey(data, Key.left),
        next = matchesKey(data, Key.right);
      if (!previous && !next) return;
      context.control.tab = (context.control.tab + (next ? 1 : -1) + count) % count;
      return { kind: "redraw" };
    },
  });
  registry.register("Modal", {
    render: (component, context) =>
      context.child(String(component.trigger), { modal: context.key }),
  });
  return registry;
}
