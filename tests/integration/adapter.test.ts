import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { describe, expect, it, vi } from "vitest";
import { A2uiController } from "../../src/extension/controller.js";
import type { TerminalRenderer } from "../../src/renderer/renderer.js";
import { create, form, update } from "../helpers/fixtures.js";

// Only host I/O is simulated; parser, store, renderer and event serialization are real.
function host(mode = "tui", keys = ["\x1b"]) {
  const widgets = new Map<string, unknown>();
  const ui = {
    setWidget: (key: string, value: unknown) => widgets.set(key, value),
    setStatus: () => {},
    theme: { fg: (_kind: string, text: string) => text },
    custom: async (factory: (...args: unknown[]) => TerminalRenderer) => {
      let result: unknown;
      const renderer = factory(
        { requestRender: () => {}, terminal: { rows: 24 } },
        ui.theme,
        {},
        (value: unknown) => {
          result = value;
        },
      );
      renderer.render(80);
      for (const key of keys) renderer.handleInput(key);
      renderer.dispose();
      return result;
    },
  };
  return {
    ctx: { mode, hasUI: mode === "tui" || mode === "rpc", ui } as unknown as ExtensionContext,
    widgets,
  };
}
function waitingHost() {
  const h = host();
  h.ctx.ui.custom = ((factory: (...args: unknown[]) => TerminalRenderer) =>
    new Promise<unknown>((resolve) => {
      const renderer = factory(
        { requestRender: () => {}, terminal: { rows: 24 } },
        h.ctx.ui.theme,
        {},
        (value: unknown) => {
          renderer.dispose();
          resolve(value);
        },
      );
      renderer.render(80);
    })) as ExtensionContext["ui"]["custom"];
  return h;
}
describe("Pi adapter workflows", () => {
  it("rejects a missing explicit preview surface instead of reporting displayed", async () => {
    const c = new A2uiController();
    const result = await c.execute(
      { messages: [], surfaceId: "missing" },
      undefined,
      host("print").ctx,
    );
    expect(result.isError).toBe(true);
    expect(result.details).toMatchObject({ status: "error", code: "INTEGRITY_ERROR" });
  });
  it.each([false, true])(
    "retains secret classification after field replacement until surface disposal (relative=%s)",
    async (relative) => {
      const secret = "DUMMY_SECRET_DO_NOT_ECHO";
      const c = new A2uiController();
      const message = create(
        "main",
        [
          {
            id: "root",
            component: "Column",
            children: [relative ? "list" : "field", "mirror", "send"],
          },
          { id: "list", component: "List", children: { componentId: "field", path: "/items" } },
          {
            id: "field",
            component: "TextField",
            label: "Private",
            variant: "obscured",
            value: { "@path": relative ? "private" : "/private" },
          },
          {
            id: "mirror",
            component: "Text",
            text: { "@path": relative ? "/items/0/private" : "/private" },
          },
          {
            id: "send",
            component: "Button",
            child: "label",
            action: {
              event: {
                name: "send",
                context: { all: { "@path": "/" } },
                userMessage: { "@path": relative ? "/items/0/private" : "/private" },
              },
            },
          },
          { id: "label", component: "Text", text: "Send" },
        ],
        { private: "", items: [{ private: "" }] },
      );
      if (!("createSurface" in message)) throw new Error("Expected create");
      message.createSurface.sendDataModel = true;
      const h = host("tui", [secret, "\x1b"]);
      await c.execute({ messages: [message], interact: true }, undefined, h.ctx);
      const preview = await c.execute(
        {
          messages: [
            {
              version: "1.0",
              updateComponents: {
                surfaceId: "main",
                components: [{ id: "field", component: "Text", text: "Removed field" }],
              },
            },
          ],
          surfaceId: "main",
        },
        undefined,
        host("print").ctx,
      );
      expect(preview.details.status).toBe("displayed");
      expect(JSON.stringify(preview)).not.toContain(secret);
      const action = await c.execute(
        { messages: [], interact: true },
        undefined,
        host("tui", ["\r"]).ctx,
      );
      expect(action.details.status).toBe("action");
      expect(action.details.metadata).toBeDefined();
      expect(JSON.stringify(action)).not.toContain(secret);
      expect(JSON.stringify(c.store.get("main").data)).toContain(secret);
      c.clear(h.ctx);
      const fresh = await c.execute(
        {
          messages: [
            create("main", [{ id: "root", component: "Text", text: { "@path": "/private" } }], {
              private: "Public",
            }),
          ],
        },
        undefined,
        host("print").ctx,
      );
      expect(fresh.content[0]?.text).toContain("Public");
    },
  );
  it("rejects expanded attack fixtures without leaking values or corrupting prior state", async () => {
    const c = new A2uiController();
    const h = host("print");
    await c.execute({ messages: [create()] }, undefined, h.ctx);
    const before = c.store.get("main");
    const cycle: Record<string, unknown> = { value: "DUMMY_SECRET_DO_NOT_ECHO" };
    cycle.self = cycle;
    for (const message of [
      update(JSON.parse('{"__proto__":{"value":"DUMMY_SECRET_DO_NOT_ECHO"}}')),
      update("DUMMY_SECRET_DO_NOT_ECHO", "/constructor/prototype/x"),
      update(cycle),
      update(new Array(100_001).fill("DUMMY_SECRET_DO_NOT_ECHO"), "/items"),
      update("DUMMY_SECRET_DO_NOT_ECHO".repeat(50_000), "/large"),
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "main",
          components: [{ id: "root", component: "Column", children: ["root"] }],
        },
      },
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "main",
          components: [
            { id: "root", component: "Text", text: "DUMMY_SECRET_DO_NOT_ECHO" },
            { id: "root", component: "Text", text: "Duplicate" },
          ],
        },
      },
    ]) {
      const result = await c.execute({ messages: [message] }, undefined, h.ctx);
      expect(result.isError).toBe(true);
      expect(JSON.stringify(result)).not.toContain("DUMMY_SECRET_DO_NOT_ECHO");
      expect(c.store.get("main")).toEqual(before);
    }
  });
  it.each(["createSurface", "updateComponents"])(
    "returns branch-relevant safe validation diagnostics for %s without corrupting state",
    async (operation) => {
      const c = new A2uiController();
      const h = host("print");
      await c.execute({ messages: [create("keep")] }, undefined, h.ctx);
      const before = c.store.get("keep");
      const result = await c.execute(
        {
          messages: [
            {
              version: "1.0",
              [operation]: {
                surfaceId: "target",
                components: [
                  { id: "root", component: "Text", text: { bad: "DUMMY_SECRET_DO_NOT_ECHO" } },
                ],
              },
            },
          ],
        },
        undefined,
        h.ctx,
      );
      expect(result.isError).toBe(true);
      expect(result.details).toMatchObject({
        status: "error",
        code: "VALIDATION_FAILED",
        path: `/${operation}/components/0/text`,
        surfaceId: "target",
        componentId: "root",
      });
      expect(JSON.stringify(result)).not.toContain("DUMMY_SECRET_DO_NOT_ECHO");
      expect(result.details.message).not.toContain("missing createSurface");
      expect(c.store.get("keep")).toEqual(before);
    },
  );
  it("locates an invalid component identifier without echoing the rejected value", async () => {
    const c = new A2uiController();
    const result = await c.execute(
      {
        messages: [
          {
            version: "1.0",
            updateComponents: {
              surfaceId: "main",
              components: [{ id: "DUMMY_SECRET_DO_NOT_ECHO-", component: "Text", text: "Safe" }],
            },
          },
        ],
      },
      undefined,
      host("print").ctx,
    );
    expect(result.details).toMatchObject({
      code: "VALIDATION_FAILED",
      path: "/updateComponents/components/0/id",
      surfaceId: "main",
    });
    expect(result.details).not.toHaveProperty("componentId");
    expect(JSON.stringify(result)).not.toContain("DUMMY_SECRET_DO_NOT_ECHO");
  });
  it.each([false, true])(
    "never returns locally entered obscured values in subsequent previews (relative=%s)",
    async (relative) => {
      const secret = "DUMMY_SECRET_DO_NOT_ECHO";
      const c = new A2uiController();
      const h = host("tui", [secret, "\x1b"]);
      const message = create(
        "main",
        [
          {
            id: "root",
            component: "Column",
            children: relative ? ["list", "sibling"] : ["field", "mirror", "sibling"],
          },
          { id: "list", component: "List", children: { componentId: "row", path: "/items" } },
          { id: "row", component: "Column", children: ["field", "mirror"] },
          {
            id: "field",
            component: "TextField",
            label: "Private",
            variant: "obscured",
            value: { "@path": relative ? "private" : "/private" },
          },
          { id: "mirror", component: "Text", text: { "@path": relative ? "private" : "/private" } },
          { id: "sibling", component: "Text", text: { "@path": "/credentials/token" } },
        ],
        { private: "", items: [{ private: "" }], credentials: { token: secret } },
      );
      const local = await c.execute({ messages: [message], interact: true }, undefined, h.ctx);
      expect(local.details.status).toBe("cancelled");
      expect(JSON.stringify(local)).not.toContain(secret);
      expect(JSON.stringify(c.store.get("main").data)).toContain(secret);
      for (const mode of ["tui", "print", "rpc"]) {
        const preview = await c.execute(
          { messages: [update("Safe", "/heading")], surfaceId: "main" },
          undefined,
          host(mode).ctx,
        );
        expect(preview.details.status).toBe("displayed");
        expect(JSON.stringify(preview)).not.toContain(secret);
        expect(preview.content[0]?.text).toContain("[REDACTED]");
      }
      c.clear(h.ctx);
    },
  );
  it("debug configuration emits only safe count status, never model contents", async () => {
    const c = new A2uiController({ debug: true });
    const h = host();
    const statuses = new Map<string, string | undefined>();
    h.ctx.ui.setStatus = (key, value) => {
      statuses.set(key, value);
    };
    await c.execute({ messages: [create()] }, undefined, h.ctx);
    expect(statuses.get("a2ui-debug")).toBe("A2UI · 1 surfaces");
    c.clear(h.ctx);
    expect(statuses.get("a2ui-debug")).toBeUndefined();
  });
  it("removes the abort listener once when Pi disposes the screen before returning", async () => {
    const controller = new A2uiController();
    const { signal } = new AbortController();
    const remove = vi.spyOn(signal, "removeEventListener");
    const result = await controller.execute(
      { messages: [create()], interact: true },
      signal,
      host().ctx,
    );
    expect(result.details.reason).toBe("escape");
    expect(remove).toHaveBeenCalledExactlyOnceWith("abort", expect.any(Function));
  });
  it("reads one surface snapshot for a preview and none for a widget invalidation", async () => {
    const controller = new A2uiController();
    const read = vi.spyOn(controller.store, "get");
    const { ctx, widgets } = host();
    await controller.execute({ messages: [create()] }, undefined, ctx);
    expect(read).toHaveBeenCalledTimes(1);
    const factory = widgets.get("a2ui:main");
    if (typeof factory !== "function") throw new Error("Missing widget");
    const widget = factory({}, ctx.ui.theme) as TerminalRenderer;
    try {
      controller.store.apply([update(1, "/count")]);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      widget.dispose();
    }
  });
  it("busy guard, abort, timeout and session clearing resolve active interaction exactly once", async () => {
    const c = new A2uiController();
    const h = waitingHost();
    const signal = new AbortController();
    const pending = c.execute({ messages: [create()], interact: true }, signal.signal, h.ctx);
    expect((await c.execute({ messages: [] }, undefined, h.ctx)).details.code).toBe("BUSY");
    signal.abort();
    expect((await pending).details.reason).toBe("agent-aborted");
    vi.useFakeTimers();
    try {
      const timed = new A2uiController({ interactionTimeoutMs: 10 });
      const wait = timed.execute({ messages: [create()], interact: true }, undefined, h.ctx);
      await vi.advanceTimersByTimeAsync(10);
      expect((await wait).details.reason).toBe("timeout");
      timed.clear(h.ctx);
    } finally {
      vi.useRealTimers();
    }
    const reset = c.execute({ messages: [], interact: true }, undefined, h.ctx);
    c.clear(h.ctx);
    expect((await reset).details.status).toBe("cancelled");
  });
  it.each(["setWidget", "setStatus"] as const)(
    "releases terminal ownership after %s throws during interactive setup",
    async (method) => {
      const controller = new A2uiController();
      const { ctx } = host();
      vi.spyOn(ctx.ui, method).mockImplementationOnce(() => {
        throw new Error("UI setup failed");
      });
      const failed = await controller.execute(
        { messages: [create()], interact: true },
        undefined,
        ctx,
      );
      expect(failed.details).toMatchObject({ status: "error", code: "INTERNAL_ERROR" });
      expect(
        (await controller.execute({ messages: [], interact: true }, undefined, ctx)).details,
      ).toMatchObject({ status: "cancelled", reason: "escape" });
    },
  );
  it("returns static fallback in print/RPC and refuses unavailable mandatory interaction", async () => {
    for (const mode of ["print", "rpc", "json"]) {
      const c = new A2uiController();
      const h = host(mode);
      const result = await c.execute({ messages: [create()] }, undefined, h.ctx);
      expect(result.content[0]?.text).toContain("Hello");
      expect(result.details.status).toBe("displayed");
      const required = await c.execute(
        { messages: [], interact: true, surfaceId: "main" },
        undefined,
        h.ctx,
      );
      expect(required.isError).toBe(true);
      expect(required.details.code).toBe("CAPABILITY_UNAVAILABLE");
      c.clear(h.ctx);
    }
  });
  it("completes action and agent can update/reopen surface in next call", async () => {
    const c = new A2uiController();
    const h = host("tui", ["Olena", "\t", " ", "\t", " ", "\t", "\r"]);
    const first = await c.execute(
      { messages: [form()], interact: true, surfaceId: "main" },
      undefined,
      h.ctx,
    );
    expect(first.details.status).toBe("action");
    expect(first.details.event).toMatchObject({
      action: { name: "submit", context: { name: "Olena" } },
    });
    const second = await c.execute({ messages: [update("Next", "/name")] }, undefined, h.ctx);
    expect(second.details.status).toBe("displayed");
    expect(c.store.get("main").data.name).toBe("Next");
    c.clear(h.ctx);
  });
  it("rejects malformed updates without corruption, handles disable, reset and cancellation", async () => {
    const c = new A2uiController();
    const h = host();
    await c.execute({ messages: [create()] }, undefined, h.ctx);
    const bad = await c.execute({ messages: [{ version: "0.8" }] }, undefined, h.ctx);
    expect(bad.isError).toBe(true);
    expect(c.store.size).toBe(1);
    const abort = new AbortController();
    abort.abort();
    expect(
      (await c.execute({ messages: [], surfaceId: "main", interact: true }, abort.signal, h.ctx))
        .details.status,
    ).toBe("cancelled");
    c.enabled = false;
    expect((await c.execute({ messages: [create("next")] }, undefined, h.ctx)).details.code).toBe(
      "DISABLED",
    );
    c.clear(h.ctx);
    expect(c.store.size).toBe(0);
  });
  it("registers nonblocking widget and refuses ambiguous interactive surface selection", async () => {
    const c = new A2uiController();
    const h = host();
    await c.execute({ messages: [create(), create("other")] }, undefined, h.ctx);
    expect(h.widgets.size).toBe(2);
    expect((await c.execute({ messages: [], interact: true }, undefined, h.ctx)).details.code).toBe(
      "SURFACE_REQUIRED",
    );
    c.clear(h.ctx);
  });
});
