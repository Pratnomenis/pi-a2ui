import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { type Configuration, configuration } from "../config/configuration.js";
import type { InteractionResult } from "../events/action.js";
import { A2uiError, fail } from "../protocol/errors.js";
import { parseMessages } from "../protocol/parser.js";
import type { Event } from "../protocol/types.js";
import { TerminalRenderer } from "../renderer/renderer.js";
import { SurfaceStore } from "../state/surface-store.js";

export interface ToolInput {
  messages: unknown;
  interact?: boolean;
  surfaceId?: string;
}
export interface ToolDetails {
  status: "displayed" | "action" | "cancelled" | "error";
  code?: string;
  message?: string;
  path?: string;
  surfaceId?: string;
  componentId?: string;
  surfaceIds?: string[];
  event?: InteractionResult["event"];
  metadata?: InteractionResult["metadata"];
  events?: Event[];
  reason?: string;
}
export interface ToolResult {
  content: { type: "text"; text: string }[];
  details: ToolDetails;
  isError?: boolean;
}
export class A2uiController {
  store: SurfaceStore;
  enabled: boolean;
  private active: TerminalRenderer | undefined;
  private busy = false;
  constructor(options: Partial<Configuration> = {}) {
    this.store = new SurfaceStore(options);
    this.enabled = this.store.limits.enabled;
  }
  configure(options: unknown): void {
    const config = configuration(options);
    this.store.clear();
    this.store = new SurfaceStore(config);
    this.enabled = config.enabled;
  }
  private result(details: ToolDetails, text = JSON.stringify(details)): ToolResult {
    const bytes = Buffer.from(text);
    const content =
      bytes.length > 48_000
        ? `${bytes.subarray(0, 47_900).toString("utf8")}\n[Output truncated; narrow action context or use ordinary text.]`
        : text;
    return {
      content: [{ type: "text", text: content }],
      details,
      ...(details.status === "error" ? { isError: true } : {}),
    };
  }
  async execute(
    input: ToolInput,
    signal: AbortSignal | undefined,
    ctx: ExtensionContext,
    viewOnly = false,
  ): Promise<ToolResult> {
    if (this.busy)
      return this.result({
        status: "error",
        code: "BUSY",
        message: "Another A2UI interaction owns the terminal",
      });
    try {
      if (!this.enabled) fail("DISABLED", "A2UI is disabled; use /pi-a2ui enable");
      if (signal?.aborted) return this.result({ status: "cancelled", reason: "agent-aborted" });
      if (input.interact && ctx.mode !== "tui")
        fail(
          "CAPABILITY_UNAVAILABLE",
          "Interactive A2UI requires Pi terminal mode; continue with ordinary text",
        );
      const messages =
        Array.isArray(input.messages) && input.messages.length === 0
          ? []
          : parseMessages(input.messages, this.store.limits);
      const applied = messages.length ? this.store.apply(messages) : { changed: [], events: [] };
      if (this.store.limits.debug && ctx.mode === "tui")
        ctx.ui.setStatus("a2ui-debug", `A2UI · ${this.store.size} surfaces`);
      for (const id of applied.changed)
        if (!this.store.ids().includes(id) && ctx.mode === "tui")
          ctx.ui.setWidget(`a2ui:${id}`, undefined);
      if (input.interact) {
        const ids = this.store.ids();
        const id = input.surfaceId ?? (ids.length === 1 ? ids[0] : undefined);
        if (!id) fail("SURFACE_REQUIRED", "Specify surfaceId when more than one surface exists");
        this.store.get(id);
        this.busy = true;
        ctx.ui.setWidget(`a2ui:${id}`, undefined);
        ctx.ui.setStatus("pi-a2ui", "A2UI · waiting for input");
        try {
          const interaction = await ctx.ui.custom<InteractionResult>((tui, theme, _keys, done) => {
            const renderer = new TerminalRenderer(this.store, id, {
              mode: viewOnly ? "viewer" : "interactive",
              redactData: viewOnly,
              done,
              requestRender: () => tui.requestRender(),
              height: () => Math.max(3, tui.terminal.rows - 4),
              style: (kind, text) => (this.store.limits.theme ? theme.fg(kind, text) : text),
            });
            this.active = renderer;
            this.store.setLifecycle(id, "waiting");
            const abort = () => renderer.cancel("agent-aborted");
            signal?.addEventListener("abort", abort, { once: true });
            const timeout = this.store.limits.interactionTimeoutMs
              ? setTimeout(() => renderer.cancel("timeout"), this.store.limits.interactionTimeoutMs)
              : undefined;
            const dispose = renderer.dispose.bind(renderer);
            renderer.dispose = () => {
              signal?.removeEventListener("abort", abort);
              if (timeout) clearTimeout(timeout);
              dispose();
            };
            if (signal?.aborted) abort();
            return renderer;
          });
          return this.result({ ...interaction, events: applied.events });
        } finally {
          this.active?.dispose();
          this.active = undefined;
          this.busy = false;
          ctx.ui.setStatus("pi-a2ui", undefined);
        }
      }
      const ids = input.surfaceId
        ? [input.surfaceId]
        : applied.changed.filter((id) => this.store.ids().includes(id));
      const previews: string[] = [];
      for (const id of ids) {
        this.store.get(id);
        const renderer = new TerminalRenderer(this.store, id, {
          mode: "preview",
          redactData: true,
        });
        previews.push(...renderer.render(80));
        renderer.dispose();
        if (ctx.mode === "tui")
          ctx.ui.setWidget(
            `a2ui:${id}`,
            (_tui, theme) =>
              new TerminalRenderer(this.store, id, {
                mode: "widget",
                height: () => 10,
                redactData: true,
                style: (kind, text) => (this.store.limits.theme ? theme.fg(kind, text) : text),
              }),
          );
      }
      if (ctx.mode !== "tui" && !this.store.limits.fallback && ids.length)
        fail("CAPABILITY_UNAVAILABLE", "Text fallback disabled");
      return this.result(
        { status: "displayed", surfaceIds: this.store.ids(), events: applied.events },
        `${JSON.stringify({ status: "displayed", surfaceIds: this.store.ids(), events: applied.events })}\n${previews.join("\n")}`,
      );
    } catch (error) {
      const known = error instanceof A2uiError;
      return this.result({
        status: "error",
        code: known ? error.code : "INTERNAL_ERROR",
        message: known ? error.message : "A2UI operation failed safely",
        ...(known ? { path: error.path, ...error.identity } : {}),
      });
    }
  }
  close(id: string | undefined, ctx: ExtensionContext): void {
    if (!id) {
      this.clear(ctx);
      return;
    }
    this.store.apply([{ version: "1.0", deleteSurface: { surfaceId: id } }]);
    if (ctx.mode === "tui") ctx.ui.setWidget(`a2ui:${id}`, undefined);
  }
  clear(ctx: ExtensionContext): void {
    this.active?.cancel("session-ended");
    this.active?.dispose();
    this.active = undefined;
    if (ctx.mode === "tui")
      for (const id of this.store.ids()) ctx.ui.setWidget(`a2ui:${id}`, undefined);
    this.store.clear();
    ctx.ui.setStatus("pi-a2ui", undefined);
    ctx.ui.setStatus("a2ui-debug", undefined);
  }
}
