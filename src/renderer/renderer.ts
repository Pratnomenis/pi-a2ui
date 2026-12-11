import {
  type Component,
  CURSOR_MARKER,
  type Focusable,
  Key,
  matchesKey,
  truncateToWidth,
} from "@earendil-works/pi-tui";
import { ControlState } from "../components/controls.js";
import { type ComponentRegistry, defaultRegistry } from "../components/registry.js";
import { actionResult, type InteractionResult, redactedModel } from "../events/action.js";
import { type ComponentDefinition, isRecord } from "../protocol/types.js";
import { sanitizeText } from "../security/safety.js";
import { absolutePath, asBoolean, asText, getPath, resolve } from "../state/data-binding.js";
import type { Surface, SurfaceStore } from "../state/surface-store.js";
import type { RenderContext } from "./context.js";
import { type Frame, lines, type Target } from "./layout.js";

export interface RendererOptions {
  mode?: "interactive" | "widget" | "preview" | "viewer";
  /** Read-only output must never resolve bindings against private input data. */
  redactData?: boolean;
  done?: (result: InteractionResult) => void;
  requestRender?: () => void;
  height?: () => number;
  style?: RenderContext["style"];
  registry?: ComponentRegistry;
}
export class TerminalRenderer implements Component, Focusable {
  focused = true;
  /** Public Pi contract: focused screens own paging instead of the transcript. */
  get capturesViewportInput(): boolean {
    return this.options.mode === "viewer" || (this.options.mode ?? "interactive") === "interactive";
  }
  private controls = new Map<string, ControlState>();
  private targets: Target[] = [];
  private focusKey: string | undefined;
  private lastWidth = 80;
  private scroll = 0;
  private viewportHeight = 22;
  private followFocus = true;
  private feedback = "";
  private finished = false;
  private disposed = false;
  private unsubscribe: () => void;
  private modal:
    | {
        component: ComponentDefinition;
        scope: string;
        index: number | undefined;
        key: string;
        restore: string | undefined;
      }
    | undefined;
  private modals = new Map<
    string,
    { component: ComponentDefinition; scope: string; index: number | undefined }
  >();
  private contexts = new Map<string, RenderContext>();
  private frame: Frame | undefined;
  private readonly registry: ComponentRegistry;
  constructor(
    private store: SurfaceStore,
    readonly surfaceId: string,
    private options: RendererOptions = {},
  ) {
    this.registry = options.registry ?? defaultRegistry();
    this.unsubscribe = store.subscribe(surfaceId, () => {
      try {
        store.get(surfaceId);
        this.invalidate();
      } catch {
        this.finish({ status: "cancelled", reason: "surface-closed" });
      }
    });
  }
  private finish(result: InteractionResult): void {
    if (this.finished || this.disposed) return;
    this.finished = true;
    this.store.setLifecycle(this.surfaceId, result.status === "action" ? "completed" : "cancelled");
    this.options.done?.(result);
  }
  private context(
    surface: Surface,
    component: ComponentDefinition,
    width: number,
    scope: string,
    index: number | undefined,
    modal: string | undefined,
  ): RenderContext {
    const key = `${scope}:${component.id}`;
    let control = this.controls.get(key);
    if (!control) {
      control = new ControlState();
      this.controls.set(key, control);
    }
    const value = (v: unknown) =>
      resolve(
        v,
        surface.data,
        scope,
        index,
        (component["@catalogId"] as string | undefined) ?? surface.catalogId,
      );
    const ctx: RenderContext = {
      surface,
      width,
      scope,
      index,
      key,
      modal,
      maxListItems: this.store.limits.maxListItems,
      control,
      focused:
        (this.options.mode ?? "interactive") === "interactive" &&
        this.focused &&
        this.focusKey === key,
      value,
      text: (v) => sanitizeText(asText(value(v))),
      child: (id, w = width, s = scope, i = index, m = modal) => this.node(surface, id, w, s, i, m),
      children: (v) => {
        if (Array.isArray(v))
          return v
            .slice(0, this.store.limits.maxRenderNodes)
            .filter((id): id is string => typeof id === "string")
            .map((id) => ({ id, scope, index }));
        if (isRecord(v) && typeof v.componentId === "string" && typeof v.path === "string") {
          const path = absolutePath(v.path, scope);
          const items = getPath(surface.data, path);
          return Array.isArray(items)
            ? items
                .slice(0, this.store.limits.maxListItems)
                .map((_, i) => ({
                  id: v.componentId as string,
                  scope: `${path === "/" ? "" : path}/${i}`,
                  index: i,
                }))
            : [];
        }
        return [];
      },
      target: (frame, c) => ({
        lines: frame.lines,
        targets: [
          {
            key,
            component: c,
            scope,
            index,
            row: Math.max(
              0,
              frame.lines.findIndex((line) => line.includes(CURSOR_MARKER)),
            ),
            modal,
          },
          ...frame.targets,
        ],
      }),
      errors: (c) => {
        const errors: string[] = [];
        for (const check of Array.isArray(c["@checks"]) ? c["@checks"] : [])
          if (isRecord(check)) {
            try {
              const result = value(check.condition);
              if (!asBoolean(result))
                errors.push(
                  sanitizeText(
                    asText(
                      isRecord(result)
                        ? (result.message ?? check.message ?? "Validation failed")
                        : (check.message ?? "Validation failed"),
                    ),
                  ),
                );
            } catch {
              errors.push(sanitizeText(asText(check.message ?? "Expression error")));
            }
          }
        if (c.component === "DateTimeInput") {
          const input = asText(value(c.value));
          const date = c.enableDate === true,
            time = c.enableTime === true;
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
                : time
                  ? /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(input)
                  : true);
          const min = asText(value(c.min)),
            max = asText(value(c.max));
          if (!valid || (min && input < min) || (max && input > max))
            errors.push("Invalid date/time or outside allowed range");
        }
        return errors;
      },
      style: this.options.style ?? ((_kind, text) => text),
    };
    this.contexts.set(key, ctx);
    if (component.component === "Modal") this.modals.set(key, { component, scope, index });
    return ctx;
  }
  private visited = 0;
  private node(
    surface: Surface,
    id: string,
    width: number,
    scope: string,
    index: number | undefined,
    modal: string | undefined,
  ): Frame {
    if (++this.visited > this.store.limits.maxRenderNodes) return lines("[render limit]", width);
    const component = surface.components.get(id);
    if (!component) return lines(`[waiting: ${sanitizeText(id)}]`, width);
    const ctx = this.context(surface, component, width, scope, index, modal);
    if (
      isRecord(component["@accessibility"]) &&
      asBoolean(ctx.value(component["@accessibility"].hidden))
    )
      return { lines: [], targets: [] };
    try {
      return this.registry.get(component.component).render(component, ctx);
    } catch {
      return lines("[component expression error]", width);
    }
  }
  private build(width: number): Frame {
    this.visited = 0;
    this.contexts.clear();
    this.modals.clear();
    const surface = this.store.get(this.surfaceId);
    if (this.options.redactData || (this.options.mode ?? "interactive") !== "interactive")
      surface.data = redactedModel(surface);
    const frame = this.modal
      ? this.node(
          surface,
          String(this.modal.component.content),
          width,
          this.modal.scope,
          this.modal.index,
          undefined,
        )
      : this.node(surface, "root", width, "/", undefined, undefined);
    this.targets = (this.options.mode ?? "interactive") === "interactive" ? frame.targets : [];
    const old = this.focusKey;
    if (!this.targets.some((target) => target.key === this.focusKey))
      this.focusKey = this.targets[0]?.key;
    if (this.focusKey !== old) {
      this.visited = 0;
      return this.build(width);
    }
    const active = new Set(this.contexts.keys());
    for (const key of this.controls.keys())
      if (!active.has(key) && !this.modal) this.controls.delete(key);
    return frame;
  }
  private hints(width: number, overflow: boolean): string[] {
    const mode = this.options.mode ?? "interactive";
    const id = sanitizeText(this.surfaceId);
    if (mode === "widget")
      return [
        ...(overflow ? lines(`/a2ui-open ${id} · more`, width).lines : []),
        ...lines(`/a2ui-close ${id} · close`, width).lines,
      ];
    const target = this.targets.find((item) => item.key === this.focusKey);
    const ctx = target ? this.contexts.get(target.key) : undefined;
    const hint =
      target && ctx
        ? this.registry.get(target.component.component).hint?.(target.component, ctx)
        : undefined;
    return lines(
      [
        ...(target ? ["Tab/Shift+Tab focus"] : []),
        ...(target?.navigation
          ? [target.navigation.direction === "horizontal" ? "←/→ buttons" : "↑/↓ buttons"]
          : []),
        ...(hint ? [hint] : []),
        "Esc close",
        ...(overflow ? ["PgUp/PgDn scroll"] : []),
      ].join(" · "),
      width,
    ).lines;
  }
  render(width: number): string[] {
    width = Math.max(1, Math.floor(width));
    this.lastWidth = width;
    if (this.disposed) return [];
    try {
      this.frame = this.build(width);
    } catch {
      return [truncateToWidth("[A2UI surface closed]", width, "")];
    }
    const mode = this.options.mode ?? "interactive";
    const header =
      this.options.style?.(
        "accent",
        `A2UI · agent-generated · ${sanitizeText(this.surfaceId)}${this.modal ? " · dialog" : ""}`,
      ) ??
      `A2UI · agent-generated · ${sanitizeText(this.surfaceId)}${this.modal ? " · dialog" : ""}`;
    if (mode === "preview")
      return [header, ...this.frame.lines].map((line) => truncateToWidth(line, width, ""));
    const height = Math.max(1, Math.floor(this.options.height?.() ?? 24));
    const prefix = [header, ...(this.feedback ? [this.feedback] : [])];
    let hints = this.hints(width, false);
    if (this.frame.lines.length > height - prefix.length - hints.length)
      hints = this.hints(width, true);
    hints = hints.slice(0, Math.max(0, height - prefix.length));
    const available = Math.max(0, height - prefix.length - hints.length);
    this.viewportHeight = available;
    const focused = this.targets.find((target) => target.key === this.focusKey);
    if (available && this.followFocus && focused && focused.row < this.scroll)
      this.scroll = focused.row;
    if (available && this.followFocus && focused && focused.row >= this.scroll + available)
      this.scroll = focused.row - available + 1;
    this.scroll =
      mode === "widget"
        ? 0
        : Math.max(0, Math.min(this.scroll, Math.max(0, this.frame.lines.length - available)));
    return [...prefix, ...this.frame.lines.slice(this.scroll, this.scroll + available), ...hints]
      .slice(0, height)
      .map((line) => truncateToWidth(line, width, ""));
  }
  handleInput(data: string): void {
    if (
      this.disposed ||
      this.finished ||
      this.options.mode === "widget" ||
      this.options.mode === "preview"
    )
      return;
    this.render(this.lastWidth);
    if (matchesKey(data, Key.escape)) {
      if (this.modal) {
        this.focusKey = this.modal.restore;
        this.modal = undefined;
        this.invalidate();
      } else this.finish({ status: "cancelled", reason: "escape" });
      return;
    }
    if (matchesKey(data, Key.tab) || matchesKey(data, "shift+tab")) {
      this.followFocus = true;
      const index = this.targets.findIndex((target) => target.key === this.focusKey),
        count = this.targets.length;
      this.focusKey = count
        ? this.targets[(index + (matchesKey(data, Key.tab) ? 1 : -1) + count) % count]?.key
        : undefined;
      this.invalidate();
      return;
    }
    if (matchesKey(data, Key.pageUp) || matchesKey(data, Key.pageDown)) {
      this.followFocus = false;
      this.scroll = Math.max(
        0,
        this.scroll +
          (matchesKey(data, Key.pageDown) ? 1 : -1) * Math.max(1, this.viewportHeight - 1),
      );
      this.invalidate();
      return;
    }
    const target = this.targets.find((item) => item.key === this.focusKey);
    if (!target) return;
    const ctx = this.contexts.get(target.key);
    if (!ctx) return;
    if (target.navigation) {
      const horizontal = target.navigation.direction === "horizontal";
      const previous = matchesKey(data, horizontal ? Key.left : Key.up);
      const next = matchesKey(data, horizontal ? Key.right : Key.down);
      if (previous || next) {
        const group = this.targets.filter(
          (item) => item.navigation?.group === target.navigation?.group,
        );
        const index = group.findIndex((item) => item.key === target.key);
        this.focusKey = group[(index + (next ? 1 : -1) + group.length) % group.length]?.key;
        this.followFocus = true;
        this.invalidate();
        return;
      }
    }
    const handler = this.registry.get(target.component.component);
    if (
      target.component.component === "Button" &&
      !matchesKey(data, Key.enter) &&
      !matchesKey(data, Key.space)
    )
      return;
    const result = handler.input?.(target.component, data, ctx);
    if (!result?.handled) return;
    if (result.action) {
      if (target.modal) {
        const modal = this.modals.get(target.modal);
        if (modal) this.modal = { ...modal, key: target.modal, restore: this.focusKey };
        this.focusKey = undefined;
        this.invalidate();
        return;
      }
      if (ctx.errors(target.component).length) return;
      try {
        const action = target.component.action;
        if (isRecord(action) && isRecord(action.functionCall)) {
          this.feedback = `Local result: ${sanitizeText(asText(ctx.value(action.functionCall)))}`;
          this.invalidate();
          return;
        }
        this.finish(
          actionResult(
            this.store.get(this.surfaceId),
            target.component,
            target.scope,
            target.index,
          ),
        );
      } catch {
        this.feedback = "Action failed safely";
        this.invalidate();
      }
      return;
    }
    if (Object.hasOwn(result, "value")) {
      try {
        const binding = target.component.value;
        if (isRecord(binding) && typeof binding["@path"] === "string")
          this.store.updateValue(
            this.surfaceId,
            absolutePath(binding["@path"], target.scope),
            result.value,
          );
        else
          this.store.apply([
            {
              version: "1.0",
              updateComponents: {
                surfaceId: this.surfaceId,
                components: [{ ...target.component, value: result.value }],
              },
            },
          ]);
        this.feedback = "";
      } catch {
        this.feedback = "Input rejected: resource or binding limit";
      }
    }
    this.invalidate();
  }
  invalidate(): void {
    if (!this.disposed) this.options.requestRender?.();
  }
  cancel(reason = "cancelled"): void {
    this.finish({ status: "cancelled", reason });
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.controls.clear();
    this.contexts.clear();
    this.modals.clear();
    this.targets = [];
    this.frame = undefined;
  }
}
