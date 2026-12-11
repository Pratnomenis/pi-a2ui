import { describe, expect, it } from "vitest";
import { configuration } from "../../src/config/configuration.js";
import { JsonlParser, parseMessages } from "../../src/protocol/parser.js";
import { validateEvent, validateMessage } from "../../src/protocol/validator.js";
import { assertSafeJson, sanitizeText } from "../../src/security/safety.js";
import { create } from "../helpers/fixtures.js";

describe("official versioned schema boundary", () => {
  it("accepts inline v1 surface and rejects obsolete or malformed envelopes", () => {
    expect(validateMessage(create())).toEqual(create());
    for (const input of [
      null,
      {},
      { ...create(), version: "0.8" },
      { ...create(), deleteSurface: { surfaceId: "main" } },
      { ...create(), theme: {} },
    ])
      expect(() => validateMessage(input)).toThrow();
    expect(() =>
      validateMessage(create("main", [{ id: "root", component: "Text", text: 2 }])),
    ).toThrow();
    expect(() => validateMessage(create("main", [{ id: "root", component: "Surface" }]))).toThrow();
    expect(() =>
      validateMessage(create("main", [{ id: "bad-id", component: "Text", text: "x" }])),
    ).toThrow();
    expect(() =>
      validateMessage(
        create("main", [{ id: "root", component: "Text", text: "x", unexpected: true }]),
      ),
    ).toThrow();
  });
  it("validates outgoing events including timestamp and correlated function errors", () => {
    const action = {
      version: "1.0",
      action: {
        name: "go",
        surfaceId: "main",
        sourceComponentId: "root",
        timestamp: "2026-12-11T12:00:00Z",
        context: {},
      },
    };
    expect(validateEvent(action)).toEqual(action);
    expect(() =>
      validateEvent({ ...action, action: { ...action.action, timestamp: "bad" } }),
    ).toThrow();
    expect(
      validateEvent({
        version: "1.0",
        rendererFunctionResponse: {
          functionCallId: "id",
          error: { code: "INVALID_FUNCTION_CALL", message: "not registered" },
        },
      }),
    ).toBeTruthy();
  });
  it("parses arrays, JSONL and arbitrary UTF-8 transport chunks without confusing partial JSON", () => {
    const line = JSON.stringify(create("українська"));
    expect(parseMessages(line)).toEqual([create("українська")]);
    expect(parseMessages(`[${line}]`)).toHaveLength(1);
    expect(parseMessages(`${line}\n${line}\n`)).toHaveLength(2);
    for (let split = 0; split < Buffer.byteLength(line); split++) {
      const p = new JsonlParser();
      const bytes = Buffer.from(`${line}\n`);
      expect([
        ...p.push(bytes.subarray(0, split)),
        ...p.push(bytes.subarray(split)),
        ...p.finish(),
      ]).toEqual([create("українська")]);
    }
    const p = new JsonlParser();
    expect(p.push('{"version":')).toEqual([]);
    expect(() => p.finish()).toThrow();
    expect(() => parseMessages("not json")).toThrow();
  });
  it("checks the whole batch budget and retains the envelope cap for larger batches", () => {
    const first = create("first");
    const second = create("second");
    const options = { maxNodes: 15 };
    expect(parseMessages([first], options)).toEqual([first]);
    expect(parseMessages([second], options)).toEqual([second]);
    expect(() => parseMessages([first, second], options)).toThrow("JSON complexity limit exceeded");

    const dataModel = { deep: {} };
    let node: Record<string, unknown> = dataModel.deep;
    for (let index = 0; index < 65; index++) {
      const child = {};
      node.next = child;
      node = child;
    }
    expect(() =>
      parseMessages([create("deep", undefined, dataModel)], { maxJsonDepth: 100 }),
    ).toThrow("JSON complexity limit exceeded");
  });
});

describe("security limits and safe defaults", () => {
  it("rejects prototype names, non-JSON values, cycles, excessive depth/size/nodes", () => {
    for (const value of [
      JSON.parse('{"__proto__":{}}'),
      { constructor: {} },
      { prototype: {} },
      { x: undefined },
      { x: Infinity },
      new Date(),
    ])
      expect(() => assertSafeJson(value)).toThrow();
    const cycle: Record<string, unknown> = {};
    cycle.x = cycle;
    expect(() => assertSafeJson(cycle)).toThrow();
    expect(() => assertSafeJson({ a: { b: { c: 1 } } }, { maxJsonDepth: 2 })).toThrow();
    expect(() => assertSafeJson("x".repeat(1_048_576))).toThrow();
    expect(() => assertSafeJson([1, 2, 3], { maxNodes: 2 })).toThrow();
    expect(() => assertSafeJson({ safe: [null, true, 1, "текст"] })).not.toThrow();
  });
  it("strips terminal, OSC clipboard, bidi and C1 controls, preserving multilingual text", () => {
    expect(
      sanitizeText("\x1b[31mПривіт\x1b[0m\x1b]52;c;ZXZpbA==\x07\x9b31m\u202eevil\r\t世界🙂"),
    ).toBe("Привітevil    世界🙂");
  });
  it.each([
    ["\x9d52;c;DUMMY_SECRET_DO_NOT_ECHO\x9cБезпечно🙂", "Безпечно🙂"],
    ["\x1bPDUMMY_SECRET_DO_NOT_ECHO\x1b\\安全", "安全"],
    ["\u2066текст\u2069\x9b31m", "текст"],
  ])(
    "strips extended OSC/DCS/C1/bidi attack strings without damaging Unicode",
    (input, expected) => {
      expect(sanitizeText(input)).toBe(expected);
    },
  );
  it("merges known options only and rejects unsafe numeric or unknown configuration", () => {
    expect(configuration({ maxSurfaces: 2 }).maxSurfaces).toBe(2);
    for (const config of [
      { maxSurfaces: 0 },
      { maxDepth: -1 },
      { enabled: "yes" },
      { unknown: true },
      { interactionTimeoutMs: Infinity },
    ])
      expect(() => configuration(config)).toThrow();
    expect(configuration({ interactionTimeoutMs: 0 }).interactionTimeoutMs).toBe(0);
  });
});
