import { stripVTControlCharacters } from "node:util";
import { expect, it } from "vitest";
import { parseMessages } from "../../src/protocol/parser.js";
import { TerminalRenderer } from "../../src/renderer/renderer.js";
import { SurfaceStore } from "../../src/state/surface-store.js";
import { create, text } from "../helpers/fixtures.js";

it("accepts formatted standalone JSON messages as well as framed JSONL", () => {
  expect(parseMessages(JSON.stringify(create(), null, 2))).toEqual([create()]);
});
it("unresolved event binding serializes null and local function action gives feedback", () => {
  const store = new SurfaceStore();
  store.apply([
    create("main", [
      {
        id: "root",
        component: "Button",
        child: "label",
        action: { event: { name: "send", context: { missing: { "@path": "/missing" } } } },
      },
      text("label", "Send"),
    ]),
  ]);
  const results: unknown[] = [];
  const renderer = new TerminalRenderer(store, "main", { done: (r) => results.push(r) });
  renderer.render(80);
  renderer.handleInput("\r");
  expect(results[0]).toMatchObject({ event: { action: { context: { missing: null } } } });
  renderer.dispose();
  store.apply([
    {
      version: "1.0",
      updateComponents: {
        surfaceId: "main",
        components: [
          {
            id: "root",
            component: "Button",
            child: "label",
            action: { functionCall: { "@call": "required", args: { value: "yes" } } },
          },
        ],
      },
    },
  ]);
  const local = new TerminalRenderer(store, "main");
  local.render(80);
  local.handleInput("\r");
  expect(stripVTControlCharacters(local.render(80).join("\n"))).toContain("Local result");
  local.dispose();
});
it("accessible labels override inferred control labels and input resource failure remains contained", () => {
  const store = new SurfaceStore({ maxDataBytes: 10 });
  store.apply([
    create("main", [
      {
        id: "root",
        component: "TextField",
        label: "Visual",
        "@accessibility": { label: "Accessible", description: "Instructions" },
        value: { "@path": "/x" },
      },
    ]),
  ]);
  const renderer = new TerminalRenderer(store, "main");
  expect(stripVTControlCharacters(renderer.render(80).join("\n"))).toContain("Accessible");
  expect(() => renderer.handleInput("x".repeat(50))).not.toThrow();
  expect(renderer.render(80).join("\n")).toContain("Input rejected");
  renderer.dispose();
});
it("relative obscured list values never leak through full model action metadata", () => {
  const store = new SurfaceStore();
  const initial = create(
    "main",
    [
      { id: "root", component: "Column", children: ["items", "send"] },
      { id: "items", component: "List", children: { componentId: "secret", path: "/items" } },
      {
        id: "secret",
        component: "TextField",
        variant: "obscured",
        label: "Secret",
        value: { "@path": "q" },
      },
      {
        id: "send",
        component: "Button",
        child: "label",
        action: { event: { name: "send", context: { all: { "@path": "/" } } } },
      },
      text("label", "Send"),
    ],
    { items: [{ q: "first-secret" }, { q: "second-secret" }] },
  );
  if (!("createSurface" in initial)) throw new Error("Expected create");
  initial.createSurface.sendDataModel = true;
  store.apply([initial]);
  const results: unknown[] = [];
  const renderer = new TerminalRenderer(store, "main", { done: (r) => results.push(r) });
  renderer.render(80);
  renderer.handleInput("\t");
  renderer.handleInput("\t");
  renderer.handleInput("\r");
  expect(JSON.stringify(results)).not.toContain("first-secret");
  expect(JSON.stringify(results)).not.toContain("second-secret");
  renderer.dispose();
});
