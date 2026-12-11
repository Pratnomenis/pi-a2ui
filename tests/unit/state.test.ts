import { describe, expect, it } from "vitest";
import { asBoolean, getPath, resolve, setPath } from "../../src/state/data-binding.js";
import { SurfaceStore } from "../../src/state/surface-store.js";
import { CATALOG, create, text, update } from "../helpers/fixtures.js";

describe("safe official JSON Pointer bindings", () => {
  it("reads absolute, relative, escaped, missing and array paths", () => {
    const data = { "a/b": { "~key": 3 }, users: [{ name: "Olena" }], flag: false, n: null };
    expect(getPath(data, "/a~1b/~0key")).toBe(3);
    expect(getPath(data, "name", "/users/0")).toBe("Olena");
    expect(getPath(data, "/missing")).toBeUndefined();
    expect(getPath(data, "/n")).toBeNull();
    expect(getPath(data, "/")).toEqual(data);
    for (const path of ["/__proto__/x", "/constructor", "/a~2b"])
      expect(() => getPath(data, path)).toThrow();
    expect(getPath(data, "/users/99")).toBeUndefined();
  });
  it("writes nested objects and arrays immutably and deletes null updates", () => {
    const data = { users: [{ name: "A" }], x: 1 };
    expect(setPath(data, "/users/0/name", "B")).toEqual({ users: [{ name: "B" }], x: 1 });
    expect(data.users[0]?.name).toBe("A");
    expect(setPath({}, "/new/0/name", "C")).toEqual({ new: [{ name: "C" }] });
    expect(setPath(data, "/x", null)).toEqual({ users: [{ name: "A" }] });
    expect(setPath(data, "/users/0", null)).toEqual({ users: [], x: 1 });
    expect(setPath(data, "/", null)).toEqual({});
    expect(() => setPath(data, "/users/999999999/x", 1)).toThrow();
    expect(() => setPath(data, "/", 3)).toThrow();
    expect(() => setPath(data, "/__proto__/x", 1)).toThrow();
  });
  it("resolves declared local validators, system index, literals and boolean coercion", () => {
    expect(resolve({ "@path": "/x" }, { x: 5 })).toBe(5);
    expect(resolve({ "@@path": "literal", nested: [{ "@path": "/x" }] }, { x: 5 })).toEqual({
      "@path": "literal",
      nested: [5],
    });
    expect(resolve({ "@call": "@index", args: { offset: 1 } }, {}, "/items/2", 2)).toBe(3);
    expect(() => resolve({ "@call": "@index" }, {})).toThrow();
    for (const [name, args, want] of [
      ["required", { value: "" }, { valid: false }],
      ["required", { value: false }, { valid: true }],
      ["email", { value: "a@b.com" }, { valid: true }],
      ["length", { value: "🙂", min: 1, max: 1 }, { valid: true }],
      ["numeric", { value: 4, min: 3, max: 5 }, { valid: true }],
      ["and", { values: [true, { valid: false }] }, false],
      ["or", { values: [false, "TRUE"] }, true],
      ["not", { value: 0 }, true],
    ] as const)
      expect(resolve({ "@call": name, args, catalogId: CATALOG }, {})).toEqual(want);
    expect(() => resolve({ "@call": "exec", args: {} }, {})).toThrow();
    expect(() => resolve({ "@evil": "x" }, {})).toThrow();
    expect(() =>
      resolve({ "@call": "required", catalogId: "unknown", args: { value: 1 } }, {}),
    ).toThrow();
    for (const [value, want] of [
      ["false", false],
      [2, true],
      [0, false],
      [null, false],
      [{}, false],
      [[1], false],
      [{ valid: true }, true],
    ] as const)
      expect(asBoolean(value)).toBe(want);
  });
});

describe("atomic independent surfaces", () => {
  it("validates batches from direct callers before committing any changes", () => {
    const store = new SurfaceStore({ maxPendingMessages: 2 });
    store.apply([create()]);
    const before = store.get("main");
    const change = update("new", "/name");
    expect(() => store.apply([change, { version: "0.8" }])).toThrow("Invalid A2UI 1.0 message");
    expect(() => store.apply([change, update(JSON.parse('{"constructor":{}}'))])).toThrow(
      "Unsafe property name",
    );
    expect(() => store.apply([change, change, change])).toThrow("Invalid message count");
    expect(store.get("main")).toEqual(before);
  });
  it("bounds retained secret classifications and rolls back excessive reclassification", () => {
    const field = (path: string) => ({
      id: "root",
      component: "TextField",
      label: "Private",
      variant: "obscured",
      value: { "@path": path },
    });
    const store = new SurfaceStore({ maxComponents: 1 });
    store.apply([create("main", [field("/a")])]);
    const before = store.get("main");
    expect(() =>
      store.apply([
        { version: "1.0", updateComponents: { surfaceId: "main", components: [field("/b")] } },
      ]),
    ).toThrow("Secret classification limit");
    expect(store.get("main")).toEqual(before);
    const bounded = new SurfaceStore({ maxDataBytes: 32 });
    expect(() => bounded.apply([create("main", [field(`/${"x".repeat(40)}`)])])).toThrow(
      "Secret classification limit",
    );
    expect(bounded.size).toBe(0);
  });
  it("creates, updates, replaces components and deletes independently", () => {
    const s = new SurfaceStore();
    s.apply([create(), create("other")]);
    s.apply([update({ x: 1 })]);
    expect(s.get("main").data).toEqual({ x: 1 });
    expect(s.get("other").data).toEqual({});
    s.apply([
      {
        version: "1.0",
        updateComponents: { surfaceId: "main", components: [text("root", "Updated")] },
      },
    ]);
    expect(s.get("main").components.get("root")?.text).toBe("Updated");
    s.apply([{ version: "1.0", deleteSurface: { surfaceId: "main" } }]);
    expect(() => s.get("main")).toThrow();
    expect(s.size).toBe(1);
    s.clear();
    expect(s.size).toBe(0);
  });
  it("rolls back a whole batch and rejects duplicates/cycles/catalog mismatch", () => {
    const s = new SurfaceStore();
    s.apply([create()]);
    expect(() => s.apply([update({ x: 1 }), create()])).toThrow();
    expect(s.get("main").data).toEqual({});
    expect(() => s.apply([create("bad", [text("root"), text("root")])])).toThrow();
    expect(() =>
      s.apply([create("bad", [{ id: "root", component: "Column", children: ["root"] }])]),
    ).toThrow();
    expect(() =>
      s.apply([
        create("bad", [{ id: "root", component: "Text", text: "x", "@catalogId": "other" }]),
      ]),
    ).toThrow();
    expect(s.size).toBe(1);
  });
  it("permits progressive missing references but reports them and enforces depth/component/surface/model limits", () => {
    const s = new SurfaceStore({ maxSurfaces: 1, maxComponents: 2, maxDepth: 2, maxDataBytes: 30 });
    s.apply([create("main", [{ id: "root", component: "Column", children: ["later"] }])]);
    expect(s.get("main").missing).toEqual(["later"]);
    expect(() => s.apply([create("other")])).toThrow();
    expect(() =>
      s.apply([
        {
          version: "1.0",
          updateComponents: { surfaceId: "main", components: [text("later"), text("third")] },
        },
      ]),
    ).toThrow();
    expect(() => s.apply([update({ long: "x".repeat(50) })])).toThrow();
    expect(() =>
      s.apply([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [{ id: "later", component: "Column", children: ["absent"] }],
          },
        },
      ]),
    ).toThrow();
    s.apply([
      { version: "1.0", updateComponents: { surfaceId: "main", components: [text("later")] } },
    ]);
    expect(s.get("main").missing).toEqual([]);
  });
  it("notifies affected surfaces once, unsubscribe/clear release observers, and isolates snapshots", () => {
    const s = new SurfaceStore();
    s.apply([create(), create("other")]);
    let count = 0;
    const unsub = s.subscribe("main", () => count++);
    s.apply([update(1, "/x"), update(2, "/y")]);
    expect(count).toBe(1);
    s.updateValue("other", "/x", 3);
    expect(count).toBe(1);
    const snapshot = s.get("main");
    snapshot.data.x = 99;
    expect(s.get("main").data.x).toBe(1);
    unsub();
    s.updateValue("main", "/x", 2);
    expect(count).toBe(1);
    s.subscribe("main", () => count++);
    s.clear();
    expect(count).toBe(2);
    s.apply([create()]);
    expect(count).toBe(2);
  });
  it("correlates renderer function rejection and refuses unsolicited agent responses", () => {
    const s = new SurfaceStore();
    expect(
      s.apply([
        {
          version: "1.0",
          callRendererFunction: {
            functionCallId: "c",
            callFunction: { "@call": "required", catalogId: CATALOG, args: { value: 1 } },
          },
        },
      ]).events,
    ).toEqual([
      {
        version: "1.0",
        rendererFunctionResponse: {
          functionCallId: "c",
          error: {
            code: "INVALID_FUNCTION_CALL",
            message: "No agent-callable functions in terminal catalog",
          },
        },
      },
    ]);
    expect(() =>
      s.apply([{ version: "1.0", agentFunctionResponse: { functionCallId: "unknown", value: 1 } }]),
    ).toThrow();
  });
});
