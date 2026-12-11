import {
  type Component,
  type Focusable,
  Key,
  matchesKey,
  truncateToWidth,
} from "@earendil-works/pi-tui";
import { ControlState } from "../components/controls.js";
import { defaultRegistry } from "../components/registry.js";
import { actionResult, type InteractionResult, redactedModel } from "../events/action.js";
import { type ComponentDefinition, isRecord } from "../protocol/types.js";
import { sanitizeInlineText, sanitizeText } from "../security/safety.js";
import { absolutePath, asBoolean, asText } from "../state/data-binding.js";
import type { SurfaceStore } from "../state/surface-store.js";
import type { Surface } from "../state/surface.js";
import { Navigation } from "./navigation.js";
import { createContext, type NodeLocation, type RenderContext } from "./context.js";
import { type Frame, lines, type Target } from "./layout.js";

interface RendererOptions {
  mode?: "interactive" | "widget" | "preview" | "viewer";
  done?: (result: InteractionResult) => void;
  requestRender?: () => void;
  height?: () => number;
  style?: RenderContext["style"];
}
export class TerminalRenderer implements Component, Focusable {
  focused = true;
  /** Public Pi contract: focused screens own paging instead of the transcript. */
  get capturesViewportInput(): boolean {
    return this.options.mode === "viewer" || (this.options.mode ?? "interactive") === "interactive";
  }
  private controls = new Map<string, ControlState>();
  private readonly navigation = new Navigation();
  private lastWidth = 80;
  private feedback = "";
  private finished = false;
  private disposed = false;
  private unsubscribe: () => void;
  private modal:
    | {
        component: ComponentDefinition;
        scope: string;
        index: number | undefined;
        restore: string | undefined;
      }
    | undefined;
  private modals = new Map<
    string,
    { component: ComponentDefinition; scope: string; index: number | undefined }
  >();
  private contexts = new Map<string, RenderContext>();
  private visited = 0;
  private readonly registry = defaultRegistry();
  constructor(
    private store: SurfaceStore,
    readonly surfaceId: string,
    private options: RendererOptions = {},
  ) {
    this.unsubscribe = store.subscribe(surfaceId, () => {
      if (store.has(surfaceId)) this.invalidate();
      else this.finish({ status: "cancelled", reason: "surface-closed" });
    });
  }
  private finish(result: InteractionResult): void {
    if (this.finished || this.disposed) return;
    this.finished = true;
    this.store.setLifecycle(this.surfaceId, result.status === "action" ? "completed" : "cancelled");
    this.options.done?.(result);
  }
  private node(surface: Surface, id: string, location: NodeLocation): Frame {
    const { width, scope, index } = location;
    if (++this.visited > this.store.limits.maxRenderNodes) return lines("[render limit]", width);
    const component = surface.components.get(id);
    if (!component) return lines(`[waiting: ${sanitizeText(id)}]`, width);
    const key = `${scope}:${component.id}`;
    let control = this.controls.get(key);
    if (!control) {
      control = new ControlState();
      this.controls.set(key, control);
    }
    const ctx = createContext(surface, component, {
      location,
      key,
      control,
      limits: this.store.limits,
      style: this.options.style,
      focused: this.interactive && this.focused && this.navigation.focusKey === key,
      renderChild: (childId, childLocation) => this.node(surface, childId, childLocation),
    });
    this.contexts.set(key, ctx);
    if (component.component === "Modal") this.modals.set(key, { component, scope, index });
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
  private get interactive(): boolean {
    return (this.options.mode ?? "interactive") === "interactive";
  }

  private build(width: number): Frame {
    const surface = this.store.get(this.surfaceId);
    if (!this.interactive) surface.data = redactedModel(surface);
    const root = this.modal ? String(this.modal.component.content) : "root";
    const location = {
      width,
      scope: this.modal?.scope ?? "/",
      index: this.modal?.index,
      modal: undefined,
    };
    const renderTree = () => {
      this.visited = 0;
      this.contexts.clear();
      this.modals.clear();
      const frame = this.node(surface, root, location);
      this.navigation.setTargets(this.interactive ? frame.targets : []);
      return frame;
    };
    const initialFocus = this.navigation.focusKey;
    let frame = renderTree();
    if (this.navigation.focusKey !== initialFocus) frame = renderTree();
    if (!this.modal)
      for (const key of this.controls.keys())
        if (!this.contexts.has(key)) this.controls.delete(key);
    return frame;
  }
  private hints(width: number, overflow: boolean): string[] {
    const mode = this.options.mode ?? "interactive";
    const id = sanitizeInlineText(this.surfaceId);
    if (mode === "widget")
      return [
        ...(overflow ? lines(`/a2ui-open ${id} · more`, width).lines : []),
        ...lines(`/a2ui-close ${id} · close`, width).lines,
      ];
    const target = this.navigation.focused;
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
    let frame: Frame;
    try {
      frame = this.build(width);
    } catch {
      return [truncateToWidth("[A2UI surface closed]", width, "")];
    }
    const mode = this.options.mode ?? "interactive";
    const title = `A2UI · agent-generated · ${sanitizeInlineText(this.surfaceId)}${this.modal ? " · dialog" : ""}`;
    const header = this.options.style?.("accent", title) ?? title;
    if (mode === "preview")
      return [header, ...frame.lines].map((line) => truncateToWidth(line, width, ""));
    const height = Math.max(1, Math.floor(this.options.height?.() ?? 24));
    const prefix = [header, ...(this.feedback ? [this.feedback] : [])];
    let hints = this.hints(width, false);
    if (frame.lines.length > height - prefix.length - hints.length) hints = this.hints(width, true);
    hints = hints.slice(0, Math.max(0, height - prefix.length));
    const available = Math.max(0, height - prefix.length - hints.length);
    const visible = this.navigation.visibleLines(frame.lines, available);
    return [...prefix, ...visible, ...hints]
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
        this.navigation.focusKey = this.modal.restore;
        this.modal = undefined;
        this.invalidate();
      } else this.finish({ status: "cancelled", reason: "escape" });
      return;
    }
    if (this.navigation.handleInput(data)) {
      this.invalidate();
      return;
    }
    const target = this.navigation.focused;
    if (!target) return;
    const ctx = this.contexts.get(target.key);
    if (!ctx) return;
    const handler = this.registry.get(target.component.component);
    const result = handler.input?.(target.component, data, ctx);
    if (!result) return;
    if (result.kind === "action") return this.activate(target, ctx);
    if (result.kind === "edit") this.edit(target, result.value);
    this.invalidate();
  }

  private activate(target: Target, ctx: RenderContext): void {
    if (target.modal) {
      const modal = this.modals.get(target.modal);
      if (modal) this.modal = { ...modal, restore: this.navigation.focusKey };
      this.navigation.focusKey = undefined;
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
        actionResult(this.store.get(this.surfaceId), target.component, target.scope, target.index),
      );
    } catch {
      this.feedback = "Action failed safely";
      this.invalidate();
    }
  }

  private edit(target: Target, value: unknown): void {
    try {
      const binding = target.component.value;
      if (isRecord(binding) && typeof binding["@path"] === "string")
        this.store.updateValue(this.surfaceId, absolutePath(binding["@path"], target.scope), value);
      else
        this.store.apply([
          {
            version: "1.0",
            updateComponents: {
              surfaceId: this.surfaceId,
              components: [{ ...target.component, value }],
            },
          },
        ]);
      this.feedback = "";
    } catch {
      this.feedback = "Input rejected: resource or binding limit";
    }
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
    this.navigation.setTargets([]);
    this.modal = undefined;
  }
}
