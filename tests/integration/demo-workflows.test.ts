import { stripVTControlCharacters } from "node:util";
import type {
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { afterEach, describe, expect, it } from "vitest";
import { register } from "../../src/extension/register.js";
import type { TerminalRenderer } from "../../src/renderer/renderer.js";

// Only host registration/input/output are simulated: commands use the real controller,
// parser, store, renderer and action serialization with shipped JSON assets.
const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose();
});
function demoHost(inputs: string[][] = [], width = 80) {
  type Command = Parameters<ExtensionAPI["registerCommand"]>[1];
  type Widget = Parameters<ExtensionContext["ui"]["setWidget"]>[1];
  const commands = new Map<string, Command>();
  const widgets = new Map<string, TerminalRenderer>();
  const frames: string[] = [];
  const results: unknown[] = [];
  const notices: string[] = [];
  const theme = { fg: (_kind: string, text: string) => text } as ExtensionContext["ui"]["theme"];
  const tui = { requestRender: () => {}, terminal: { rows: 24 } } as unknown as TUI;
  register({
    registerFlag: () => {},
    registerTool: () => {},
    on: () => () => {},
    registerCommand: (name: string, definition: Command) => commands.set(name, definition),
  } as unknown as ExtensionAPI);
  const ctx = {
    mode: "tui",
    ui: {
      theme,
      setStatus: () => {},
      notify: (message: string) => notices.push(message),
      setWidget: (key: string, content: Widget) => {
        widgets.get(key)?.dispose();
        widgets.delete(key);
        if (typeof content === "function")
          widgets.set(key, content(tui, theme) as TerminalRenderer);
      },
      custom: async (factory: (...args: unknown[]) => TerminalRenderer) => {
        let result: unknown;
        const renderer = factory(tui, theme, {}, (value: unknown) => {
          result = value;
          results.push(value);
        });
        try {
          frames.push(stripVTControlCharacters(renderer.render(width).join("\n")));
          for (const input of inputs.shift() ?? []) {
            renderer.handleInput(input);
            frames.push(stripVTControlCharacters(renderer.render(width).join("\n")));
          }
          if (!result) throw new Error("Scripted demo did not finish its screen");
          return result;
        } finally {
          renderer.dispose();
        }
      },
    },
  } as unknown as ExtensionCommandContext;
  cleanup.push(() => {
    for (const widget of widgets.values()) widget.dispose();
  });
  return {
    commandNames: [...commands.keys()].sort(),
    frames,
    results,
    notices,
    widgets,
    async command(name: string, args = "") {
      const definition = commands.get(name);
      if (!definition) throw new Error(`Missing command: ${name}`);
      await definition.handler(args, ctx);
    },
  };
}

describe("end-to-end demo command behavior", () => {
  it("exposes four commands and routes advanced actions through /pi-a2ui", async () => {
    const h = demoHost();
    expect(h.commandNames).toEqual(["a2ui-close", "a2ui-demo", "a2ui-open", "pi-a2ui"]);
    await h.command("pi-a2ui");
    expect(h.notices.at(-1)).toContain("/a2ui-demo [example]");
    await h.command("pi-a2ui", "status");
    expect(h.notices.at(-1)).toContain("surfaces none");
    expect(h.notices.at(-1)).not.toContain("Limits");
    await h.command("pi-a2ui", "status --verbose");
    expect(h.notices.at(-1)).toContain("Limits");
    await h.command("pi-a2ui", "disable");
    await h.command("pi-a2ui", "status");
    expect(h.notices.at(-1)).toContain("disabled");
    await h.command("pi-a2ui", "enable");
    await h.command("pi-a2ui", "status");
    expect(h.notices.at(-1)).toContain("enabled");
  });

  it("shows submitted configuration values after editing the form", async () => {
    const h = demoHost([["x", ...Array<string>(6).fill("\t"), " ", "\t", "\r"]]);
    await h.command("a2ui-demo", "configuration");
    const [heading, ...body] = (h.notices.at(-1) ?? "").split("\n");
    expect(heading).toBe("A2UI demo configuration: action · configure");
    expect(JSON.parse(body.join("\n"))).toEqual({
      name: expect.stringContaining("x"),
      framework: ["None"],
      version: ["Latest"],
      testing: ["Vitest"],
      styling: ["CSS"],
      git: true,
      ci: true,
    });
  });

  it.each(["confirmation", "configuration"])(
    "%s puts action buttons on one line and selects Cancel with Right",
    async (name) => {
      const keys =
        name === "configuration"
          ? [...Array<string>(7).fill("\t"), "\x1b[C", "\r"]
          : ["\x1b[C", "\r"];
      for (const width of [80, 120, 200]) {
        const h = demoHost([keys], width);
        await h.command("a2ui-demo", name);
        const row = h.frames
          .join("\n")
          .split("\n")
          .find((line) => line.includes("[ Cancel ]"));
        expect(row).toMatch(/\[ (Confirm|Submit) \] {1,2}>?\[ Cancel \]/);
        expect(h.results).toMatchObject([{ event: { action: { name: "cancel" } } }]);
        expect(h.notices.at(-1)).toBe(`A2UI demo ${name}: action · cancel`);
      }
    },
  );
  it("shows the bound name after Send", async () => {
    const h = demoHost([["x", "\t", "\r"]]);
    await h.command("a2ui-demo", "binding");
    expect(h.notices.at(-1)).toMatch(/"name": "[^"]*x[^"]*"/);
  });

  it("shows priority and date after Done in the extended dialog", async () => {
    const right = "\x1b[C";
    const h = demoHost([["\t", right, "\t", "\x1b[F", "\x7f", "2", "\t", right, "\t", "\r", "\r"]]);
    await h.command("a2ui-demo", "extended");
    expect(h.notices.at(-1)).toContain('"priority": 6');
    expect(h.notices.at(-1)).toContain('"date": "2026-12-12"');
  });

  it("wizard applies step2 after Next, preserves edited name and returns Finish", async () => {
    const h = demoHost([
      ["\x1b[H", ...Array<string>(7).fill("\x1b[3~"), "Edited", "\t", "\r"],
      ["\r"],
    ]);
    await h.command("a2ui-demo", "wizard");
    expect(h.frames.join("\n")).toContain("Step 2 of 2");
    expect(h.results).toMatchObject([
      { event: { action: { name: "next", context: { form: { name: "Edited" } } } } },
      { event: { action: { name: "finish", context: { name: "Edited" } } } },
    ]);
    expect(h.notices.at(-1)).toContain('"name": "Edited"');
  });
  it("wizard cancellation does not open step2", async () => {
    const h = demoHost([["\x1b"]]);
    await h.command("a2ui-demo", "wizard");
    expect(h.results).toEqual([{ status: "cancelled", reason: "escape" }]);
    expect(h.frames.join("\n")).not.toContain("Step 2 of 2");
  });
  it("recovery actually rejects invalid input, then opens a distinct usable surface", async () => {
    const h = demoHost([["\r"]]);
    await h.command("a2ui-demo", "recovery");
    expect(h.notices.join("\n")).toContain("VALIDATION_FAILED");
    expect(h.frames.join("\n")).toContain("Recovery");
    expect(h.results).toMatchObject([{ event: { action: { surfaceId: "recovery" } } }]);
    await h.command("pi-a2ui", "status");
    expect(h.notices.at(-1)).toContain("surfaces recovery");
    expect(h.notices.at(-1)).not.toContain("surfaces invalid");
  });
  it("list remains nonblocking, visibly marks its items and can be closed by ID", async () => {
    const h = demoHost();
    await h.command("a2ui-demo", "list");
    const widget = h.widgets.get("a2ui:list");
    expect(widget).toBeDefined();
    const output = widget?.render(80).join("\n");
    expect(output).toContain("• First");
    expect(output).toContain("• Другий");
    expect(output).toContain("• 第三🙂");
    expect(output).toContain("/a2ui-close list");
    expect(output).not.toContain("Tab/Shift+Tab");
    expect(h.results).toEqual([]);
    await h.command("a2ui-close", "list");
    expect(h.widgets.size).toBe(0);
    await h.command("pi-a2ui", "status");
    expect(h.notices.at(-1)).toContain("surfaces none");
  });
  it("dashboard exposes overflow through a read-only viewer and returns to its widget after Escape", async () => {
    const h = demoHost([["\x1b[6~", "\r", "\t", "\x1b"]], 40);
    await h.command("a2ui-demo", "dashboard");
    const output = h.widgets.get("a2ui:dashboard")?.render(23).join("\n");
    expect(output).toContain("/a2ui-open dashboard");
    expect(output).not.toContain("Enter/Space");
    await h.command("a2ui-open", "dashboard");
    expect(h.frames.join("\n")).toContain("Coverage");
    expect(h.frames.join("\n")).not.toContain("Tab/Shift+Tab");
    expect(h.results).toEqual([{ status: "cancelled", reason: "escape" }]);
    expect(h.widgets.has("a2ui:dashboard")).toBe(true);
  });
  it("resize opens a focused viewer, stacks at 40 columns and reveals the right block by paging", async () => {
    const h = demoHost([[...Array<string>(10).fill("\x1b[6~"), "\x1b"]], 40);
    await h.command("a2ui-demo", "resize");
    expect(h.frames.join("\n")).toContain("Emoji");
    expect(h.frames.join("\n")).toContain("Esc close");
    expect(h.frames.join("\n")).not.toContain("Tab/Shift+Tab");
    expect(
      h.frames
        .join("\n")
        .split("\n")
        .find((line) => line.includes("Українська")),
    ).not.toContain("Emoji");
    expect(h.results).toEqual([{ status: "cancelled", reason: "escape" }]);
    expect(h.widgets.size).toBe(0);
  });
});
