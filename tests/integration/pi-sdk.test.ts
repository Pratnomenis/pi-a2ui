import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAgentSession,
  DefaultResourceLoader,
  initTheme,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";
import { expect, it } from "vitest";
import extension from "../../src/index.js";
import type { TerminalRenderer } from "../../src/renderer/renderer.js";
import { create } from "../helpers/fixtures.js";

it("actual Pi SDK loads extension, executes tool, handles commands and shuts down without model access", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-sdk-"));
  try {
    const settings = SettingsManager.inMemory({});
    const loader = new DefaultResourceLoader({
      cwd: dir,
      agentDir: dir,
      settingsManager: settings,
      noExtensions: true,
      noSkills: true,
      noPromptTemplates: true,
      noThemes: true,
      extensionFactories: [extension],
    });
    await loader.reload();
    const { session } = await createAgentSession({
      cwd: dir,
      agentDir: dir,
      settingsManager: settings,
      resourceLoader: loader,
      sessionManager: SessionManager.inMemory(dir),
      noTools: "builtin",
    });
    try {
      await session.bindExtensions({});
      expect(session.getActiveToolNames()).toContain("pi-a2ui");
      const tool = session.getToolDefinition("pi-a2ui");
      if (!tool) throw new Error("No a2ui tool");
      const result = await tool.execute(
        "fixture",
        { messages: [create()] },
        undefined,
        undefined,
        session.extensionRunner.createToolContext("fixture", undefined),
      );
      expect(result.content).toEqual([
        expect.objectContaining({ text: expect.stringContaining("Hello") }),
      ]);
      await session.prompt("/pi-a2ui status");
      await session.prompt("/pi-a2ui status --verbose");
      await session.prompt("/pi-a2ui");
      await session.prompt("/a2ui-demo unknown");
      await session.prompt("/a2ui-close missing");
      const before = await session.extensionRunner.emitBeforeAgentStart(
        { messageType: "user", prompt: "fixture" },
        { cwd: dir, sections: { existing: "keep" } },
      );
      expect(before.systemPromptOptions.sections.existing).toBe("keep");
      expect(before.systemPromptOptions.sections["pi-a2ui"]).toContain("A2UI 1.0");
      expect(before.systemPromptOptions.sections["pi-a2ui"]).toContain("a2ui-collaboration");
      await session.prompt("/pi-a2ui disable");
      const after = await session.extensionRunner.emitBeforeAgentStart(
        { messageType: "user", prompt: "fixture" },
        { cwd: dir, sections: { existing: "keep" } },
      );
      expect(after.systemPromptOptions.sections["pi-a2ui"]).toBeUndefined();
      const disabled = await tool.execute(
        "disabled",
        { messages: [create("next")] },
        undefined,
        undefined,
        session.extensionRunner.createToolContext("disabled", undefined),
      );
      expect(disabled.isError).toBe(true);
      await session.prompt("/pi-a2ui enable");
      await session.prompt("/a2ui-demo dashboard");
      await session.prompt("/a2ui-demo collaboration");
      const collaboration = await tool.execute(
        "collaboration-preview",
        { messages: [], surfaceId: "ci_clarification" },
        undefined,
        undefined,
        session.extensionRunner.createToolContext("collaboration-preview", undefined),
      );
      expect(collaboration.details).toMatchObject({ status: "displayed" });
      expect(JSON.stringify(collaboration.content)).toContain("Уточнення CI");
      initTheme("dark", false);
      const ui = session.extensionRunner.createToolContext("fixture", undefined).ui;
      const notifications: string[] = [];
      const actions: unknown[] = [];
      const hostErrors: string[] = [];
      const keys = [
        " ",
        "\t",
        "\x1b[B",
        " ",
        "\t",
        "\x1b[B",
        " ",
        "\t",
        "Нічні перевірки",
        "\t",
        "\r",
        "\r",
      ];
      const custom = (async (
        factory: (...args: unknown[]) => TerminalRenderer | Promise<TerminalRenderer>,
      ) => {
        let result: unknown;
        const renderer = await Promise.resolve()
          .then(() =>
            factory(
              { requestRender: () => {}, terminal: { rows: 30 } },
              ui.theme,
              {},
              (value: unknown) => {
                result = value;
                actions.push(value);
              },
            ),
          )
          .catch((error: unknown) => {
            hostErrors.push(String(error));
            throw error;
          });
        try {
          for (const width of [40, 80]) renderer.render(width);
          for (const key of keys) renderer.handleInput(key);
        } catch (error) {
          hostErrors.push(String(error));
          throw error;
        } finally {
          renderer.dispose();
        }
        return result;
      }) as typeof ui.custom;
      await session.bindExtensions({
        mode: "tui",
        uiContext: { ...ui, custom, notify: (message) => notifications.push(message) },
      });
      await session.prompt("/a2ui-demo collaboration");
      expect(actions, [...notifications, ...hostErrors].join("\n")).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        status: "action",
        event: {
          action: {
            name: "clarification_submitted",
            context: {
              answers: {
                runner: ["linux"],
                node: ["24"],
                coverage: ["no"],
                other: "Нічні перевірки",
              },
            },
          },
        },
      });
      expect(notifications.join("\n")).toContain("clarification_submitted");
      expect(notifications.join("\n")).toContain("Нічні перевірки");
      await session.bindExtensions({
        mode: "rpc",
        uiContext: { ...ui, notify: (message) => notifications.push(message) },
      });
      const rawSurfaceId = "форма\x1b]0;fixture\x07\nрядок";
      const surface = await tool.execute(
        "surface-status",
        { messages: [create(rawSurfaceId)] },
        undefined,
        undefined,
        session.extensionRunner.createToolContext("surface-status", undefined),
      );
      expect(surface.details).toMatchObject({ status: "displayed" });
      await session.prompt("/pi-a2ui status");
      expect(notifications.at(-1)?.split("\n")[2]).toContain("форма рядок");
      expect(notifications.at(-1)).not.toContain("\x1b");
      expect(notifications.at(-1)).not.toContain("\x07");
      await session.prompt("/a2ui-demo collaboration");
      expect(actions).toHaveLength(1);
      expect(notifications.at(-1)).toContain("displayed");
      await session.prompt("/a2ui-close");
      await session.extensionRunner.emit({
        type: "session_tree",
        oldLeafId: null,
        newLeafId: null,
      });
      session.extensionRunner.setFlagValue("a2ui-config", "not JSON");
      await session.extensionRunner.emit({ type: "session_start", reason: "reload" });
      const invalidConfig = await tool.execute(
        "invalid-config",
        { messages: [create()] },
        undefined,
        undefined,
        session.extensionRunner.createToolContext("invalid-config", undefined),
      );
      expect(invalidConfig.isError).toBe(true);
      await session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
    } finally {
      session.dispose();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
