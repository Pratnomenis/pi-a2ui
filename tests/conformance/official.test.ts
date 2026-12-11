import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { parseMessages } from "../../src/protocol/parser.js";
import { validateEvent, validateMessage } from "../../src/protocol/validator.js";
import { TerminalRenderer } from "../../src/renderer/renderer.js";
import { SurfaceStore } from "../../src/state/surface-store.js";

const json = (path: string): Record<string, unknown> => JSON.parse(readFileSync(path, "utf8"));

it("vendored schemas and official fixtures exactly match recorded upstream checksums", () => {
  const provenance = json("schemas/provenance.json");
  for (const [path, hash] of Object.entries(provenance.files as Record<string, string>))
    expect(createHash("sha256").update(readFileSync(path)).digest("hex"), path).toBe(hash);
});

describe("unmodified upstream schema fixtures", () => {
  // Independent Basic Catalog oracle: does not claim the terminal supports all Basic functions.
  const ajv = new Ajv2020({ strict: false });
  addFormats.default(ajv);
  const base = "https://a2ui.org/specification/v1_0/";
  ajv.addSchema({ ...json("catalogs/basic-v1.json"), $id: `${base}catalog.json` });
  ajv.addSchema(json("schemas/v1_0/common_types.json"));
  const incoming = ajv.compile(json("schemas/v1_0/agent_to_renderer.json"));
  const outgoing = ajv.compile(json("schemas/v1_0/renderer_to_agent.json"));
  for (const name of [
    "initial_state_validation",
    "renderer_messages",
    "text_variants",
    "icon_checks",
    "tabs_checks",
    "function_response",
    "checkable_components",
    "call_function_message",
  ]) {
    const fixture = json(`tests/fixtures/official/${name}.json`);
    const fixtureAjv = new Ajv2020({ strict: false });
    addFormats.default(fixtureAjv);
    fixtureAjv.addSchema({
      ...json(
        fixture.catalog
          ? `tests/fixtures/official/${String(fixture.catalog)}`
          : "catalogs/basic-v1.json",
      ),
      $id: `${base}catalog.json`,
    });
    fixtureAjv.addSchema(json("schemas/v1_0/common_types.json"));
    const fixtureIncoming = fixtureAjv.compile(json("schemas/v1_0/agent_to_renderer.json"));
    for (const test of fixture.tests as { description: string; valid: boolean; data: unknown }[])
      it(`${name}: ${test.description}`, () => {
        const validator = fixture.schema === "renderer_to_agent.json" ? outgoing : fixtureIncoming;
        expect(validator(test.data), JSON.stringify(validator.errors)).toBe(test.valid);
        if (fixture.schema === "renderer_to_agent.json") {
          if (test.valid) expect(() => validateEvent(test.data)).not.toThrow();
          else expect(() => validateEvent(test.data)).toThrow();
        }
      });
  }
  it("accepts official contact-form messages under Basic Catalog but terminal rejects unsupported regex/formatDate honestly", () => {
    const source = readFileSync("tests/fixtures/official/contact_form_example.jsonl", "utf8");
    for (const line of source.trim().split("\n")) expect(incoming(JSON.parse(line))).toBe(true);
    expect(() => parseMessages(source)).toThrow();
  });
});

describe("shipped examples conform and render", () => {
  for (const name of readdirSync("examples").filter(
    (name) => name.endsWith(".json") && !name.includes("invalid") && !name.includes("step2"),
  ))
    it(name, () => {
      const messages = parseMessages(readFileSync(`examples/${name}`, "utf8"));
      for (const message of messages) expect(() => validateMessage(message)).not.toThrow();
      const store = new SurfaceStore();
      store.apply(messages);
      for (const id of store.ids()) {
        const renderer = new TerminalRenderer(store, id);
        expect(renderer.render(80).length).toBeGreaterThan(1);
        renderer.dispose();
      }
      store.clear();
    });
  it("wizard updates in a later batch and malformed input cannot poison recovery", () => {
    const store = new SurfaceStore();
    store.apply(parseMessages(readFileSync("examples/wizard.json", "utf8")));
    store.apply(parseMessages(readFileSync("examples/wizard-step2.json", "utf8")));
    expect(store.get("wizard").components.get("title")?.text).toBe("Step 2 of 2");
    expect(() => parseMessages(readFileSync("examples/invalid.json", "utf8"))).toThrow();
    expect(store.size).toBe(1);
    store.clear();
    store.apply(parseMessages(readFileSync("examples/recovery.json", "utf8")));
    expect(store.size).toBe(1);
  });
});
