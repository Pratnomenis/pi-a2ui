import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  DefaultResourceLoader,
  formatSkillsForPrompt,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { expect, it } from "vitest";
import type { InteractionResult } from "../../src/events/action.js";
import { parseMessages } from "../../src/protocol/parser.js";
import { TerminalRenderer } from "../../src/renderer/renderer.js";
import { SurfaceStore } from "../../src/state/surface-store.js";

it("installed local package discovers and advertises one automatically invocable collaboration skill", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-skill-"));
  try {
    const loader = new DefaultResourceLoader({
      cwd: dir,
      agentDir: dir,
      settingsManager: SettingsManager.inMemory({ packages: [resolve(".")] }),
      noExtensions: true,
      noPromptTemplates: true,
      noThemes: true,
    });
    await loader.reload();
    const result = loader.getSkills();
    expect(result.diagnostics).toEqual([]);
    const bundled = result.skills.filter(
      (skill) => skill.baseDir === resolve("skills/a2ui-collaboration"),
    );
    expect(bundled.map((skill) => skill.name)).toEqual(["a2ui-collaboration"]);
    const skill = bundled[0];
    if (!skill) throw new Error("Missing skill after discovery");
    expect(skill.filePath).toBe(resolve("skills/a2ui-collaboration/SKILL.md"));
    expect(skill.disableModelInvocation).toBe(false);
    expect(formatSkillsForPrompt(result.skills)).toContain("a2ui-collaboration");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);

it("skill's runnable example collects choices and custom text through a real one-shot action", () => {
  const file = "skills/a2ui-collaboration/clarification.json";
  expect(existsSync(file), "Runnable example is required").toBe(true);
  const input: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (typeof input !== "object" || input === null || !("messages" in input))
    throw new Error("Expected tool arguments");
  const store = new SurfaceStore();
  store.apply(parseMessages(input.messages));
  const id = store.ids()[0];
  if (!id) throw new Error("No example surface");
  const results: InteractionResult[] = [];
  const renderer = new TerminalRenderer(store, id, { done: (result) => results.push(result) });
  renderer.render(80);
  renderer.handleInput(" ");
  renderer.handleInput("\t");
  renderer.handleInput("\x1b[B");
  renderer.handleInput(" ");
  renderer.handleInput("\t");
  renderer.handleInput("\x1b[B");
  renderer.handleInput(" ");
  renderer.handleInput("\t");
  renderer.handleInput("Нічні перевірки");
  renderer.handleInput("\t");
  renderer.handleInput("\r");
  renderer.handleInput("\r");
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({
    status: "action",
    event: {
      version: "1.0",
      action: {
        name: "clarification_submitted",
        context: {
          answers: { runner: ["linux"], node: ["24"], coverage: ["no"], other: "Нічні перевірки" },
        },
      },
    },
  });
  renderer.dispose();
  store.clear();
});
