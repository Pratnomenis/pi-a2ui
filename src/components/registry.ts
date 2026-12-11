import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import { type ComponentDefinition, isRecord } from "../protocol/types.js";
import type { ComponentHandler, RenderContext } from "../renderer/context.js";
import { border, horizontal, lines, vertical } from "../renderer/layout.js";
import { asBoolean } from "../state/data-binding.js";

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
function layout(component: ComponentDefinition, ctx: RenderContext, horizontalLayout: boolean) {
  const children = ctx.children(component.children);
  const count = children.length;
  const gap = count > 1 ? 1 : 0;
  const stacked = !horizontalLayout || ctx.width < 24 * count;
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
                group: ctx.key,
                direction: stacked ? ("vertical" as const) : ("horizontal" as const),
              },
            }
          : target,
      ),
    };
  };
  if (stacked)
    return groupButtons(
      vertical(children.map((child) => ctx.child(child.id, ctx.width, child.scope, child.index))),
    );
  const available = ctx.width - gap * Math.max(0, count - 1);
  const weights = children.map((child) =>
    Number(ctx.surface.components.get(child.id)?.weight ?? 1),
  );
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const widths = weights.map((weight) => Math.max(1, Math.floor((available * weight) / sum)));
  if (widths.length)
    widths[widths.length - 1] =
      (widths[widths.length - 1] ?? 1) + available - widths.reduce((a, b) => a + b, 0);
  const frames = children.map((child, index) =>
    ctx.child(child.id, widths[index], child.scope, child.index),
  );
  const compact =
    component.component === "Row" &&
    children.every((child) => {
      const definition = ctx.surface.components.get(child.id);
      return definition?.component === "Button" && definition.weight === undefined;
    });
  const rowWidths = compact
    ? frames.map((frame) =>
        frame.lines.reduce((width, line) => Math.max(width, visibleWidth(line)), 1),
      )
    : widths;
  return groupButtons(horizontal(frames, rowWidths, gap, component.align));
}
function field(component: ComponentDefinition, ctx: RenderContext) {
  ctx.control.text.sync(ctx.text(component.value));
  const content = ctx.control.text.render(
    ctx.width,
    ctx.focused,
    component.variant === "obscured",
    ctx.text(component.placeholder),
  );
  return ctx.target(
    vertical([
      lines(label(component, ctx), ctx.width),
      { lines: content, targets: [] },
      lines(
        isRecord(component["@accessibility"])
          ? ctx.text(component["@accessibility"].description)
          : "",
        ctx.width,
      ),
      lines(ctx.errors(component).join("; "), ctx.width),
    ]),
    component,
  );
}
function label(
  component: ComponentDefinition,
  ctx: RenderContext,
  inferred: unknown = component.label,
): string {
  const attrs = component["@accessibility"];
  return ctx.text(isRecord(attrs) ? (attrs.label ?? inferred) : inferred);
}
function inputField(component: ComponentDefinition, data: string, ctx: RenderContext) {
  ctx.control.text.sync(ctx.text(component.value));
  const handled = ctx.control.text.input(data, component.variant === "longText");
  return { handled, ...(handled ? { value: ctx.control.text.value } : {}) };
}
function options(component: ComponentDefinition, ctx: RenderContext): Record<string, unknown>[] {
  return (Array.isArray(component.options) ? component.options : [])
    .filter(isRecord)
    .filter((option) =>
      ctx.text(option.label).toLocaleLowerCase().includes(ctx.control.filter.toLocaleLowerCase()),
    )
    .slice(0, ctx.maxListItems);
}
export function defaultRegistry(): ComponentRegistry {
  const registry = new ComponentRegistry();
  registry.register("Text", {
    render: (c, x) =>
      lines(x.style(c.variant === "caption" ? "dim" : "text", x.text(c.text)), x.width),
  });
  for (const name of ["Image", "Video", "AudioPlayer"])
    registry.register(name, {
      render: (c, x) =>
        lines(
          `[${name}: ${x.text(c.description) || x.text(c.url)} · no external loading]`,
          x.width,
        ),
    });
  registry.register("Icon", {
    render: (c, x) =>
      lines(
        `[${isRecord(c.name) && "svgPath" in c.name ? "custom icon" : x.text(c.name)}]`,
        x.width,
      ),
  });
  registry.register("Divider", {
    render: (c, x) => lines(c.axis === "vertical" ? "│" : "─".repeat(x.width), x.width),
  });
  registry.register("Column", { render: (c, x) => layout(c, x, false) });
  registry.register("Row", { render: (c, x) => layout(c, x, true) });
  registry.register("List", { render: (c, x) => layout(c, x, c.direction === "horizontal") });
  registry.register("Card", {
    render: (c, x) =>
      border(x.child(String(c.child), x.width >= 4 ? x.width - 2 : x.width), x.width),
  });
  registry.register("Button", {
    render: (c, x) => {
      const child = x.child(String(c.child), Math.max(1, x.width - 4));
      const errors = x.errors(c);
      const content = lines(
        `${x.focused ? ">" : " "}[ ${label(c, x, child.lines.join(" "))} ]${errors.length ? " (disabled)" : ""}`,
        x.width,
      );
      content.lines = content.lines.map((line) => x.style(x.focused ? "accent" : "text", line));
      return vertical([
        errors.length ? content : x.target(content, c),
        lines(errors.join("; "), x.width),
      ]);
    },
    hint: () => "Enter/Space act",
    input: () => ({ handled: true, action: true }),
  });
  const fieldHint = (c: ComponentDefinition) =>
    `←/→ cursor · Type to edit${c.variant === "longText" ? " · Enter newline" : ""}`;
  registry.register("TextField", { render: field, hint: fieldHint, input: inputField });
  registry.register("CheckBox", {
    render: (c, x) =>
      x.target(
        vertical([
          lines(
            `${x.focused ? ">" : " "}[${asBoolean(x.value(c.value)) ? "x" : " "}] ${label(c, x)}`,
            x.width,
          ),
          lines(x.errors(c).join("; "), x.width),
        ]),
        c,
      ),
    hint: () => "Enter/Space toggle",
    input: (c, data, x) => ({
      handled: matchesKey(data, Key.space) || matchesKey(data, Key.enter),
      value: !asBoolean(x.value(c.value)),
    }),
  });
  registry.register("ChoicePicker", {
    render: (c, x) => {
      const opts = options(c, x);
      x.control.choice = Math.max(0, Math.min(x.control.choice, opts.length - 1));
      const value = x.value(c.value);
      const selected = Array.isArray(value) ? value : [];
      return x.target(
        vertical([
          lines(label(c, x), x.width),
          lines(c.filterable ? `Filter: ${x.control.filter}` : "", x.width),
          ...opts.map((option, index) =>
            lines(
              `${x.focused && x.control.choice === index ? ">" : " "}[${selected.includes(option.value) ? "x" : " "}] ${x.text(option.label)}`,
              x.width,
            ),
          ),
          lines(x.errors(c).join("; "), x.width),
        ]),
        c,
      );
    },
    hint: () => "↑/↓ choices · Enter/Space select",
    input: (c, data, x) => {
      const opts = options(c, x);
      const state = x.control;
      if (matchesKey(data, Key.up) || matchesKey(data, Key.left))
        state.choice = Math.max(0, state.choice - 1);
      else if (matchesKey(data, Key.down) || matchesKey(data, Key.right))
        state.choice = Math.min(opts.length - 1, state.choice + 1);
      else if (matchesKey(data, Key.home)) state.choice = 0;
      else if (matchesKey(data, Key.end)) state.choice = opts.length - 1;
      else if (matchesKey(data, Key.enter) || matchesKey(data, Key.space)) {
        const option = opts[state.choice];
        if (!option) return { handled: true };
        const current = x.value(c.value);
        const selected = Array.isArray(current) ? current : [];
        return {
          handled: true,
          value:
            c.variant === "multipleSelection"
              ? selected.includes(option.value)
                ? selected.filter((value) => value !== option.value)
                : [...selected, option.value]
              : [option.value],
        };
      } else if (c.filterable && matchesKey(data, Key.backspace))
        state.filter = state.filter.slice(0, -1);
      else if (c.filterable && !data.includes("\x1b") && data.charCodeAt(0) >= 32)
        state.filter += x.text(data);
      else return { handled: false };
      return { handled: true };
    },
  });
  registry.register("Slider", {
    render: (c, x) =>
      x.target(
        vertical([
          lines(
            `${x.focused ? ">" : " "}${label(c, x)} ${x.text(c.value)} [${c.min ?? 0}…${c.max}]`,
            x.width,
          ),
          lines(x.errors(c).join("; "), x.width),
        ]),
        c,
      ),
    hint: () => "←/→ adjust",
    input: (c, data, x) => {
      const min = Number(c.min ?? 0),
        max = Number(c.max),
        step = (max - min) / Number(c.steps ?? 100),
        current = Number(x.value(c.value) ?? min);
      const up = matchesKey(data, Key.right) || matchesKey(data, Key.up),
        down = matchesKey(data, Key.left) || matchesKey(data, Key.down);
      const home = matchesKey(data, Key.home),
        end = matchesKey(data, Key.end);
      return {
        handled: up || down || home || end,
        value: home ? min : end ? max : Math.max(min, Math.min(max, current + (up ? step : -step))),
      };
    },
  });
  registry.register("DateTimeInput", { render: field, hint: fieldHint, input: inputField });
  registry.register("Tabs", {
    render: (c, x) => {
      const tabs = (Array.isArray(c.tabs) ? c.tabs : []).filter(isRecord);
      x.control.tab = Math.min(x.control.tab, tabs.length - 1);
      const header = x.target(
        lines(
          tabs
            .map(
              (tab, index) =>
                `${index === x.control.tab ? (x.focused ? ">[" : "[") : " "}${x.text(tab.title)}${index === x.control.tab ? "]" : " "}`,
            )
            .join(" │ "),
          x.width,
        ),
        c,
      );
      return vertical([header, x.child(String(tabs[x.control.tab]?.child ?? ""))]);
    },
    hint: () => "←/→ tabs",
    input: (c, data, x) => {
      const count = Array.isArray(c.tabs) ? c.tabs.length : 1;
      const prev = matchesKey(data, Key.left),
        next = matchesKey(data, Key.right);
      if (prev || next) x.control.tab = (x.control.tab + (next ? 1 : -1) + count) % count;
      return { handled: prev || next };
    },
  });
  registry.register("Modal", {
    render: (c, x) => x.child(String(c.trigger), undefined, undefined, undefined, x.key),
  });
  return registry;
}
