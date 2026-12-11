import { stripVTControlCharacters } from "node:util";
import { visibleWidth } from "@earendil-works/pi-tui";
import { describe, expect, it } from "vitest";
import type { ComponentDefinition } from "../../src/protocol/types.js";
import { TerminalRenderer } from "../../src/renderer/renderer.js";
import { SurfaceStore } from "../../src/state/surface-store.js";
import { create, form, text } from "../helpers/fixtures.js";

const plain = (lines: string[]) => stripVTControlCharacters(lines.join("\n"));
function setup(components?: ComponentDefinition[]) {
  const store = new SurfaceStore();
  store.apply([components ? create("main", components) : form()]);
  const results: unknown[] = [];
  const renderer = new TerminalRenderer(store, "main", {
    done: (value) => results.push(value),
    height: () => 24,
  });
  renderer.render(80);
  return { store, renderer, results };
}

describe("native reactive form", () => {
  it("edits name, updates mirror, toggles and selects, serializes one action only", () => {
    const { store, renderer, results } = setup();
    renderer.handleInput("Olena");
    expect(store.get("main").data.name).toBe("Olena");
    expect(plain(renderer.render(80))).toContain("Olena");
    renderer.handleInput("\t");
    renderer.handleInput(" ");
    renderer.handleInput("\t");
    renderer.handleInput("\x1b[B");
    renderer.handleInput(" ");
    renderer.handleInput("\t");
    renderer.handleInput("\r");
    renderer.handleInput("\r");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      status: "action",
      event: {
        version: "1.0",
        action: { name: "submit", context: { name: "Olena", agree: true, choice: ["b"] } },
      },
    });
    renderer.dispose();
  });
  it("preserves cursor on compatible updates, supports grapheme editing and navigation", () => {
    const { store, renderer } = setup();
    renderer.handleInput("А🙂界");
    renderer.handleInput("\x1b[D");
    renderer.handleInput("\x7f");
    expect(store.get("main").data.name).toBe("А界");
    store.updateValue("main", "/other", 1);
    renderer.render(40);
    renderer.handleInput("Б");
    expect(store.get("main").data.name).toBe("АБ界");
    renderer.handleInput("\x1b[H");
    renderer.handleInput("\x1b[3~");
    expect(store.get("main").data.name).toBe("Б界");
    renderer.handleInput("\x1b[F");
    renderer.handleInput("!");
    expect(store.get("main").data.name).toBe("Б界!");
    renderer.dispose();
  });
  it("handles Escape, disposal and external deletion once without stale input", () => {
    const { store, renderer, results } = setup();
    renderer.handleInput("\x1b");
    renderer.handleInput("x");
    expect(results).toHaveLength(1);
    expect(store.get("main").data.name).toBe("");
    renderer.dispose();
    const next = setup();
    next.store.clear();
    expect(next.results).toEqual([{ status: "cancelled", reason: "surface-closed" }]);
    next.renderer.dispose();
  });
  it("skips failed checks/hidden controls and restores focus when component is removed", () => {
    const { store, renderer, results } = setup();
    store.apply([
      {
        version: "1.0",
        updateComponents: {
          surfaceId: "main",
          components: [
            { id: "root", component: "Column", children: ["submit"] },
            {
              id: "submit",
              component: "Button",
              child: "submitLabel",
              action: { event: { name: "go" } },
              "@checks": [{ condition: { "@path": "/valid" }, message: "Required" }],
            },
          ],
        },
      },
    ]);
    renderer.render(80);
    renderer.handleInput("\r");
    expect(results).toEqual([]);
    expect(plain(renderer.render(80))).toContain("Required");
    store.updateValue("main", "/valid", true);
    renderer.render(80);
    renderer.handleInput("\r");
    expect(results).toHaveLength(1);
    renderer.dispose();
  });
});

describe("registry layouts and terminal bounds", () => {
  const variants: [string, Record<string, unknown>][] = [
    ["Text", { text: "Привіт 🙂 世界 é\n" + "x".repeat(220) }],
    ["Icon", { name: "check" }],
    ["Image", { url: "https://invalid/image.png", description: "Portrait" }],
    ["Video", { url: "https://invalid/video" }],
    ["AudioPlayer", { url: "https://invalid/audio" }],
    ["Row", { children: ["child", "second"], align: "center" }],
    ["Column", { children: ["child"] }],
    ["List", { children: ["child"] }],
    ["Card", { child: "child" }],
    [
      "Tabs",
      {
        tabs: [
          { title: "One", child: "child" },
          { title: "Two", child: "second" },
        ],
      },
    ],
    ["Modal", { trigger: "trigger", content: "child" }],
    ["Divider", {}],
    ["Button", { child: "child", action: { event: { name: "go" } } }],
    ["CheckBox", { label: "Check", value: false }],
    ["TextField", { label: "Name", value: "text" }],
    ["ChoicePicker", { options: [{ label: "One", value: "one" }], value: [] }],
    ["Slider", { label: "Level", value: 3, max: 10 }],
    ["DateTimeInput", { value: "2026-12-11", enableDate: true }],
  ];
  it.each(variants)(
    "renders %s at all required widths and reacts to updates",
    (component, props) => {
      const { store, renderer } = setup([
        { id: "root", component, ...props },
        text("child", "Привіт 世界🙂"),
        text("second", "Second"),
        {
          id: "trigger",
          component: "Button",
          child: "second",
          action: { event: { name: "open" } },
        },
      ]);
      for (const width of [1, 10, 40, 80, 120, 200]) {
        const lines = renderer.render(width);
        expect(lines.length).toBeLessThanOrEqual(24);
        expect(lines.every((line) => visibleWidth(line) <= width)).toBe(true);
      }
      expect(plain(renderer.render(80))).toContain("A2UI");
      store.updateValue("main", "/x", 1);
      renderer.render(40);
      renderer.invalidate();
      renderer.dispose();
    },
  );
  it("moves between enabled buttons only inside their Row and follows stacked direction", () => {
    const { renderer, results } = setup([
      { id: "root", component: "Column", children: ["actions", "outside"] },
      { id: "actions", component: "Row", children: ["first", "disabled", "last"] },
      {
        id: "first",
        component: "Button",
        child: "firstLabel",
        action: { event: { name: "first" } },
      },
      {
        id: "disabled",
        component: "Button",
        child: "disabledLabel",
        action: { event: { name: "disabled" } },
        "@checks": [{ condition: { "@path": "/enabled" }, message: "Unavailable" }],
      },
      { id: "last", component: "Button", child: "lastLabel", action: { event: { name: "last" } } },
      {
        id: "outside",
        component: "Button",
        child: "outsideLabel",
        action: { event: { name: "outside" } },
      },
      text("firstLabel", "First"),
      text("disabledLabel", "Disabled"),
      text("lastLabel", "Last"),
      text("outsideLabel", "Outside"),
    ]);
    renderer.render(120);
    renderer.handleInput("\x1b[C");
    expect(plain(renderer.render(120))).toContain(">[ Last ]");
    renderer.handleInput("\x1b[C");
    expect(plain(renderer.render(120))).toContain(">[ First ]");
    renderer.render(40);
    renderer.handleInput("\x1b[B");
    expect(plain(renderer.render(40))).toContain(">[ Last ]");
    renderer.handleInput("\r");
    expect(results).toMatchObject([{ event: { action: { name: "last" } } }]);
    renderer.dispose();
  });
  it("packs unweighted button Rows using Unicode cell widths and updated labels", () => {
    const { store, renderer } = setup([
      { id: "root", component: "Row", children: ["save", "cancel"] },
      { id: "save", component: "Button", child: "saveLabel", action: { event: { name: "save" } } },
      {
        id: "cancel",
        component: "Button",
        child: "cancelLabel",
        action: { event: { name: "cancel" } },
      },
      text("saveLabel", { "@path": "/label" }),
      text("cancelLabel", "Скасувати"),
    ]);
    store.updateValue("main", "/label", "Зберегти🙂");
    for (const width of [80, 120, 200]) {
      const row = renderer.render(width).find((line) => line.includes("[ Скасувати ]"));
      expect(row?.trimEnd()).toBe(">[ Зберегти🙂 ]  [ Скасувати ]");
      expect(renderer.render(width).every((line) => visibleWidth(line) <= width)).toBe(true);
    }
    store.updateValue("main", "/label", "保存👩‍💻");
    expect(
      renderer
        .render(80)
        .find((line) => line.includes("[ Скасувати ]"))
        ?.trimEnd(),
    ).toBe(">[ 保存👩‍💻 ]  [ Скасувати ]");
    renderer.render(40);
    renderer.handleInput("\x1b[B");
    expect(plain(renderer.render(40))).toContain(">[ Скасувати ]");
    renderer.dispose();
  });
  it("preserves explicitly weighted button Row widths", () => {
    const { renderer } = setup([
      { id: "root", component: "Row", children: ["first", "last"] },
      {
        id: "first",
        component: "Button",
        weight: 1,
        child: "firstLabel",
        action: { event: { name: "first" } },
      },
      {
        id: "last",
        component: "Button",
        weight: 3,
        child: "lastLabel",
        action: { event: { name: "last" } },
      },
      text("firstLabel", "First"),
      text("lastLabel", "Last"),
    ]);
    expect(
      renderer
        .render(80)
        .find((line) => line.includes("[ Last ]"))
        ?.indexOf("[ Last ]"),
    ).toBe(21);
    renderer.dispose();
  });
  it("shows Tabs focus after date input and describes arrows instead of button activation", () => {
    const { renderer } = setup([
      {
        id: "root",
        component: "Tabs",
        tabs: [
          { title: "Controls", child: "date" },
          { title: "Dialog", child: "panel" },
        ],
      },
      {
        id: "date",
        component: "DateTimeInput",
        label: "Date",
        value: "2026-12-11",
        enableDate: true,
      },
      text("panel", "Second panel"),
    ]);
    expect(plain(renderer.render(80))).toContain(">[Controls]");
    expect(plain(renderer.render(80))).toContain("←/→ tabs");
    expect(plain(renderer.render(80))).not.toContain("Enter/Space act");
    renderer.handleInput("\t");
    expect(plain(renderer.render(80))).not.toContain(">[Controls]");
    renderer.handleInput("\t");
    expect(plain(renderer.render(80))).toContain(">[Controls]");
    renderer.handleInput("\x1b[C");
    expect(plain(renderer.render(80))).toContain(">[Dialog]");
    expect(plain(renderer.render(80))).toContain("Second panel");
    renderer.dispose();
  });
  it("stacks two content columns at a useful narrow width without losing Unicode text", () => {
    const { renderer } = setup([
      { id: "root", component: "Row", children: ["left", "right"] },
      text("left", "Left Українська"),
      text("right", "Right 世界🙂"),
    ]);
    const narrow = renderer.render(40);
    expect(narrow.find((line) => line.includes("Left"))).not.toContain("Right");
    expect(plain(narrow)).toContain("Right 世界🙂");
    const wide = renderer.render(80);
    expect(wide.find((line) => line.includes("Left"))).toContain("Right");
    expect(wide.find((line) => line.includes("Left"))?.indexOf("Right")).toBe(40);
    renderer.dispose();
  });
  it("supports dynamic relative list instances and bounded viewport", () => {
    const { store, renderer } = setup([
      { id: "root", component: "List", children: { componentId: "item", path: "/items" } },
      {
        id: "item",
        component: "TextField",
        label: { "@path": "name" },
        value: { "@path": "name" },
      },
    ]);
    store.updateValue(
      "main",
      "/items",
      Array.from({ length: 150 }, (_, i) => ({ name: `item ${i}` })),
    );
    renderer.render(40);
    renderer.handleInput("Z");
    expect((store.get("main").data.items as { name: string }[])[0]?.name).toBe("item 0Z");
    for (let i = 0; i < 30; i++) renderer.handleInput("\t");
    expect(plain(renderer.render(40))).toContain("item 30");
    renderer.handleInput("\x1b[6~");
    expect(renderer.render(40).length).toBeLessThanOrEqual(24);
    renderer.dispose();
  });
  it("switches tabs and traps modal focus; Escape restores trigger, then cancels", () => {
    const { renderer, results } = setup([
      {
        id: "root",
        component: "Tabs",
        tabs: [
          { title: "One", child: "one" },
          { title: "Two", child: "modal" },
        ],
      },
      text("one", "First panel"),
      { id: "modal", component: "Modal", trigger: "trigger", content: "inside" },
      {
        id: "trigger",
        component: "Button",
        child: "label",
        action: { event: { name: "ignored" } },
      },
      text("label", "Open"),
      { id: "inside", component: "TextField", label: "Inside", value: "" },
    ]);
    expect(plain(renderer.render(80))).toContain("First panel");
    renderer.handleInput("\x1b[C");
    expect(plain(renderer.render(80))).toContain("Open");
    renderer.handleInput("\t");
    renderer.handleInput("\r");
    expect(plain(renderer.render(80))).toContain("Inside");
    expect(results).toEqual([]);
    renderer.handleInput("\x1b");
    expect(plain(renderer.render(80))).toContain("Open");
    expect(results).toEqual([]);
    renderer.handleInput("\x1b");
    expect(results).toHaveLength(1);
    renderer.dispose();
  });
  it("masks secrets and does not return them in action context or sendDataModel", () => {
    const { store, renderer, results } = setup([
      { id: "root", component: "Column", children: ["secret", "send"] },
      {
        id: "secret",
        component: "TextField",
        variant: "obscured",
        label: "Password",
        value: { "@path": "/password" },
      },
      {
        id: "send",
        component: "Button",
        child: "label",
        action: {
          event: {
            name: "send",
            context: { everything: { "@path": "/" }, secret: { "@path": "/password" } },
          },
        },
      },
      text("label", "Send"),
    ]);
    renderer.handleInput("supersecret");
    expect(plain(renderer.render(80))).not.toContain("supersecret");
    expect(store.get("main").data.password).toBe("supersecret");
    renderer.handleInput("\t");
    renderer.handleInput("\r");
    expect(JSON.stringify(results)).not.toContain("supersecret");
    expect(JSON.stringify(results)).toContain("REDACTED");
    renderer.dispose();
  });
});
