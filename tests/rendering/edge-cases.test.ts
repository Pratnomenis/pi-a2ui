import { stripVTControlCharacters } from "node:util";
import { describe, expect, it } from "vitest";
import { TextControl } from "../../src/components/controls.js";
import { defaultRegistry } from "../../src/components/registry.js";
import type { ComponentDefinition } from "../../src/protocol/types.js";
import { TerminalRenderer } from "../../src/renderer/renderer.js";
import { SurfaceStore } from "../../src/state/surface-store.js";
import { create, text } from "../helpers/fixtures.js";

const plain = (renderer: TerminalRenderer, width = 40) =>
  stripVTControlCharacters(renderer.render(width).join("\n"));
const setup = (components: ComponentDefinition[], data: Record<string, unknown> = {}) => {
  const store = new SurfaceStore();
  store.apply([create("main", components, data)]);
  const renderer = new TerminalRenderer(store, "main", { height: () => 10 });
  renderer.render(40);
  return { store, renderer };
};

describe("interactive edge cases", () => {
  it.each(["TextField", "DateTimeInput"])(
    "keeps missing %s bindings and waiting state intact during cursor navigation",
    (component) => {
      const { store, renderer } = setup([
        { id: "root", component, label: "Input", value: { "@path": "/entry" } },
      ]);
      try {
        store.setLifecycle("main", "waiting");
        const before = store.get("main");
        for (const key of ["\x1b[D", "\x1b[C", "\x1b[H", "\x1b[F", "\x7f", "\x1b[3~"])
          renderer.handleInput(key);
        expect(store.get("main")).toEqual(before);
        renderer.handleInput("2026-12-11");
        expect(store.get("main").data).toEqual({ entry: "2026-12-11" });
        expect(store.get("main").lifecycle).toBe("waiting");
      } finally {
        renderer.dispose();
      }
    },
  );
  it("buffers empty bracketed paste start safely and supports multiline grapheme edits", () => {
    const control = new TextControl();
    control.input("\x1b[200~", true);
    control.input("first\nsecond\x1b[201~", true);
    expect(control.value).toBe("first\nsecond");
    control.input("\r", true);
    control.input("🙂", true);
    expect(control.value).toBe("first\nsecond\n🙂");
    control.input("\x1b[D", true);
    control.input("\x1b[3~", true);
    expect(control.value).toBe("first\nsecond\n");
    expect(control.input("\r", false)).toBe(false);
    expect(control.input("\x1b[A", false)).toBe(false);
    control.sync("new");
    expect(control.render(1, true, false, "")).toHaveLength(1);
    control.sync("");
    expect(stripVTControlCharacters(control.render(40, false, false, "empty").join(""))).toBe(
      "empty",
    );
  });
  it("manual PageDown can scroll away from focus instead of snapping back", () => {
    const { renderer } = setup([
      {
        id: "root",
        component: "Column",
        children: ["field", ...Array.from({ length: 30 }, (_, i) => `line_${i}`)],
      },
      { id: "field", component: "TextField", label: "First", value: "" },
      ...Array.from({ length: 30 }, (_, i) => text(`line_${i}`, `line ${i}`)),
    ]);
    const before = plain(renderer);
    renderer.handleInput("\x1b[6~");
    expect(plain(renderer)).not.toBe(before);
    renderer.handleInput("\x1b[5~");
    expect(plain(renderer)).toBe(before);
    renderer.dispose();
  });
  it("selects/toggles multiple choices, filters and handles boundary navigation", () => {
    const { store, renderer } = setup(
      [
        {
          id: "root",
          component: "ChoicePicker",
          variant: "multipleSelection",
          filterable: true,
          value: { "@path": "/selected" },
          options: [
            { label: "Apple", value: "a" },
            { label: "Berry", value: "b" },
          ],
        },
      ],
      { selected: [] },
    );
    renderer.handleInput(" ");
    renderer.handleInput("\x1b[F");
    renderer.handleInput("\r");
    expect(store.get("main").data.selected).toEqual(["a", "b"]);
    renderer.handleInput("\r");
    expect(store.get("main").data.selected).toEqual(["a"]);
    renderer.handleInput("\x1b[H");
    renderer.handleInput("\x1b[A");
    renderer.handleInput("\x1b[D");
    renderer.handleInput("\x1b[C");
    renderer.handleInput("Apple");
    expect(plain(renderer)).not.toContain("Berry");
    renderer.handleInput("\x7f");
    renderer.handleInput("unknown");
    renderer.handleInput("\r");
    expect(store.get("main").data.selected).toEqual(["a"]);
    renderer.dispose();
  });
  it("slider clamps/snaps range and date input rejects invalid calendar/range", () => {
    const slider = setup(
      [
        {
          id: "root",
          component: "Slider",
          min: 0,
          max: 10,
          steps: 10,
          value: { "@path": "/level" },
        },
      ],
      { level: 5 },
    );
    slider.renderer.handleInput("\x1b[C");
    expect(slider.store.get("main").data.level).toBe(6);
    slider.renderer.handleInput("\x1b[D");
    expect(slider.store.get("main").data.level).toBe(5);
    slider.renderer.handleInput("\x1b[F");
    slider.renderer.handleInput("\x1b[A");
    expect(slider.store.get("main").data.level).toBe(10);
    slider.renderer.handleInput("\x1b[H");
    slider.renderer.handleInput("\x1b[B");
    expect(slider.store.get("main").data.level).toBe(0);
    slider.renderer.handleInput("?");
    slider.renderer.dispose();
    const date = setup(
      [
        {
          id: "root",
          component: "DateTimeInput",
          value: { "@path": "/date" },
          enableDate: true,
          min: "2026-01-01",
          max: "2026-12-31",
        },
      ],
      { date: "2026-02-30" },
    );
    expect(plain(date.renderer)).toContain("Invalid date");
    date.store.updateValue("main", "/date", "2026-12-11");
    expect(plain(date.renderer)).not.toContain("Invalid date");
    date.renderer.dispose();
  });
  it("registry refuses unknown/duplicate handlers and SVG/media fallback stays text", () => {
    const registry = defaultRegistry();
    expect(() => registry.get("unknown")).toThrow();
    expect(() => registry.register("Text", registry.get("Text"))).toThrow();
    expect(registry.names()).toHaveLength(18);
    const { renderer } = setup([{ id: "root", component: "Icon", name: { svgPath: "M0 0" } }]);
    expect(plain(renderer)).toContain("custom icon");
    renderer.dispose();
  });
  it("read-only widgets advertise close/open commands, never focus or accept input", () => {
    const store = new SurfaceStore();
    store.apply([
      create(
        "main",
        [
          {
            id: "root",
            component: "Column",
            children: ["field", ...Array.from({ length: 30 }, (_, i) => `line_${i}`)],
          },
          { id: "field", component: "TextField", label: "Public", value: { "@path": "/name" } },
          ...Array.from({ length: 30 }, (_, i) => text(`line_${i}`, `line ${i}`)),
        ],
        { name: "Original" },
      ),
    ]);
    const renderer = new TerminalRenderer(store, "main", { mode: "widget", height: () => 10 });
    const output = plain(renderer, 80);
    expect(output).toContain("/a2ui-close main");
    expect(output).toContain("/a2ui-open main");
    expect(output).not.toContain("Tab/Shift+Tab");
    expect(output).not.toContain("Enter/Space");
    renderer.handleInput("Changed");
    renderer.handleInput("\t");
    renderer.handleInput("\x1b[6~");
    expect(plain(renderer, 80)).toBe(output);
    expect(store.get("main").data.name).toBe("Original");
    renderer.dispose();
  });
  it("a read-only viewer reaches every line at 40/80/120/200 columns and cannot submit controls", () => {
    const store = new SurfaceStore();
    store.apply([
      create("main", [
        {
          id: "root",
          component: "Column",
          children: [...Array.from({ length: 30 }, (_, i) => `line_${i}`), "send"],
        },
        ...Array.from({ length: 30 }, (_, i) => text(`line_${i}`, `Українська 世界🙂 line ${i}`)),
        { id: "send", component: "Button", child: "label", action: { event: { name: "send" } } },
        text("label", "Send"),
      ]),
    ]);
    for (const width of [40, 80, 120, 200]) {
      const results: unknown[] = [];
      const renderer = new TerminalRenderer(store, "main", {
        mode: "viewer",
        height: () => 10,
        done: (result) => results.push(result),
      });
      expect(plain(renderer, width)).toContain("line 0");
      expect(plain(renderer, width)).not.toContain("Tab/Shift+Tab");
      expect(plain(renderer, width)).toContain("Esc close");
      const visited: string[] = [];
      for (let page = 0; page < 10; page++) {
        visited.push(plain(renderer, width));
        renderer.handleInput("\x1b[6~");
      }
      for (let line = 0; line < 30; line++) expect(visited.join("\n")).toContain(`line ${line}`);
      expect(plain(renderer, width)).toContain("Send");
      renderer.handleInput("\r");
      renderer.handleInput("\t");
      expect(results).toEqual([]);
      renderer.handleInput("\x1b");
      expect(results).toEqual([{ status: "cancelled", reason: "escape" }]);
      renderer.dispose();
    }
  });
  it("static previews include all bounded content without claiming terminal shortcuts", () => {
    const store = new SurfaceStore();
    store.apply([
      create("main", [text("root", Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n"))]),
    ]);
    const renderer = new TerminalRenderer(store, "main", { mode: "preview" });
    expect(plain(renderer, 80)).toContain("line 29");
    expect(plain(renderer, 80)).not.toContain("Tab/Shift+Tab");
    expect(plain(renderer, 80)).not.toContain("/a2ui-close");
    renderer.dispose();
  });
  it("handles tiny height, disabled focus and display-only unknown keys safely", () => {
    const { renderer, store } = setup([text("root", "Text")]);
    renderer.handleInput("?");
    renderer.handleInput("\t");
    renderer.handleInput("\x1b[Z");
    renderer.focused = false;
    expect(plain(renderer, 1).length).toBeGreaterThan(0);
    renderer.cancel();
    renderer.dispose();
    expect(renderer.render(0)).toEqual([]);
    store.clear();
  });
});
