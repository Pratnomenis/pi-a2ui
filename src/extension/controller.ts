import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { type Configuration, configuration } from "../config/configuration.js";
import type { InteractionResult } from "../events/action.js";
import { A2uiError, fail } from "../protocol/errors.js";
import { decodeMessages } from "../protocol/parser.js";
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
      const { changed, events } = this.applyMessages(input.messages, ctx);
      if (input.interact) {
        const id = input.surfaceId ?? (this.store.size === 1 ? this.store.ids()[0] : undefined);
        if (!id) fail("SURFACE_REQUIRED", "Specify surfaceId when more than one surface exists");
        const interaction = await this.openInteraction(id, ctx, {
          signal,
          mode: viewOnly ? "viewer" : "interactive",
        });
        return this.result({ ...interaction, events });
      }
      const ids = input.surfaceId ? [input.surfaceId] : changed.filter((id) => this.store.has(id));
      const previews = ids.flatMap((id) => this.renderPreview(id, ctx));
      if (ctx.mode !== "tui" && !this.store.limits.fallback && ids.length)
        fail("CAPABILITY_UNAVAILABLE", "Text fallback disabled");
      const details: ToolDetails = { status: "displayed", surfaceIds: this.store.ids(), events };
      return this.result(details, `${JSON.stringify(details)}\n${previews.join("\n")}`);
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
  private applyMessages(messages: unknown, ctx: ExtensionContext) {
    const applied =
      Array.isArray(messages) && messages.length === 0
        ? { changed: [], events: [] }
        : this.store.apply(decodeMessages(messages, this.store.limits.maxMessageBytes));
    if (ctx.mode === "tui") {
      if (this.store.limits.debug)
        ctx.ui.setStatus("a2ui-debug", `A2UI · ${this.store.size} surfaces`);
      for (const id of applied.changed)
        if (!this.store.has(id)) ctx.ui.setWidget(`a2ui:${id}`, undefined);
    }
    return applied;
  }

  private async openInteraction(
    id: string,
    ctx: ExtensionContext,
    { signal, mode }: { signal: AbortSignal | undefined; mode: "viewer" | "interactive" },
  ): Promise<InteractionResult> {
    if (!this.store.has(id)) fail("INTEGRITY_ERROR", "Surface does not exist");
    const abort = () => this.active?.cancel("agent-aborted");
    let timeout: ReturnType<typeof setTimeout> | undefined;
    this.busy = true;
    try {
      ctx.ui.setWidget(`a2ui:${id}`, undefined);
      ctx.ui.setStatus("pi-a2ui", "A2UI · waiting for input");
      return await ctx.ui.custom<InteractionResult>((tui, theme, _keys, done) => {
        const renderer = new TerminalRenderer(this.store, id, {
          mode,
          done,
          requestRender: () => tui.requestRender(),
          height: () => Math.max(3, tui.terminal.rows - 4),
          style: (kind, text) => (this.store.limits.theme ? theme.fg(kind, text) : text),
        });
        this.active = renderer;
        this.store.setLifecycle(id, "waiting");
        signal?.addEventListener("abort", abort, { once: true });
        const { interactionTimeoutMs } = this.store.limits;
        if (interactionTimeoutMs)
          timeout = setTimeout(() => renderer.cancel("timeout"), interactionTimeoutMs);
        if (signal?.aborted) abort();
        return renderer;
      });
    } finally {
      signal?.removeEventListener("abort", abort);
      clearTimeout(timeout);
      this.active?.dispose();
      this.active = undefined;
      this.busy = false;
      ctx.ui.setStatus("pi-a2ui", undefined);
    }
  }

  private renderPreview(id: string, ctx: ExtensionContext): string[] {
    if (!this.store.has(id)) fail("INTEGRITY_ERROR", "Surface does not exist");
    const renderer = new TerminalRenderer(this.store, id, { mode: "preview" });
    try {
      const preview = renderer.render(80);
      if (ctx.mode === "tui") this.showWidget(id, ctx);
      return preview;
    } finally {
      renderer.dispose();
    }
  }

  private showWidget(id: string, ctx: ExtensionContext): void {
    ctx.ui.setWidget(
      `a2ui:${id}`,
      (_tui, theme) =>
        new TerminalRenderer(this.store, id, {
          mode: "widget",
          height: () => 10,
          style: (kind, text) => (this.store.limits.theme ? theme.fg(kind, text) : text),
        }),
    );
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
