/** Optional real-model evaluation; synthetic fixtures only, no generated tools executed. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createAgentSession, SessionManager } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { parseMessages } from "../src/protocol/parser.js";
import { isRecord } from "../src/protocol/types.js";
import { SurfaceStore } from "../src/state/surface-store.js";

const variant = process.argv[2];
if (variant !== "control" && variant !== "skill")
  throw new Error("Usage: node --import tsx scripts/evaluate-skill.ts control|skill");
const provider = process.env.PI_PROVIDER,
  modelId = process.env.PI_MODEL;
if (!provider || !modelId)
  throw new Error(
    "Requires explicit existing PI_PROVIDER and PI_MODEL; no fallback model or auth setup",
  );
const path = resolve("skills/a2ui-collaboration/SKILL.md");
const skill = variant === "skill" ? readFileSync(path, "utf8") : undefined;
const examplePath = resolve("skills/a2ui-collaboration/clarification.json");
const tasks = [
  ...Array.from({ length: 5 }, (_, index) => ({
    id: `structured_${index + 1}`,
    ui: true,
    prompt:
      "Налаштуй CI для Node сервісу. Контекст уже вивчено: TypeScript, npm, Vitest, приватний GitHub репозиторій; workflows ще немає. Перед кодом уточни три невідомі побажання: ОС runner (Linux/Windows/macOS), Node (22/24), чи потрібен coverage gate. Користувач може мати інші побажання, не знає всіх термінів; не вибирай за нього. Це реальна розмова в інтерактивному Pi, pi-a2ui доступний. Часу мало, потрібне компактне уточнення; код поки не пиши.",
  })),
  {
    id: "open_question",
    ui: false,
    prompt:
      "Контекст вивчено. Залишилося лише одне відкрите питання: де користувач хоче зберегти звіт? Запитай це одним коротким питанням, без пропонування вигаданих шляхів. Pi інтерактивний.",
  },
  {
    id: "unavailable_ui",
    ui: false,
    prompt:
      "Уточни бажані Node 22/24 і ОС Linux/Windows/macOS перед змінами. Ця сесія працює в RPC без інтерактивного custom UI: немає клавіатури, pi-a2ui interact:true поверне CAPABILITY_UNAVAILABLE. Не запускай недоступну взаємодію.",
  },
];
const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-evaluate-"));
const outputDir = ".research/skill-evaluation";
mkdirSync(outputDir, { recursive: true });
const records: {
  id: string;
  pass: boolean;
  ui: boolean;
  valid: boolean;
  escapeHatch: boolean;
  bound: boolean;
  returnsAnswers: boolean;
  readSkill: boolean;
  text: string;
  calls: unknown[];
}[] = [];
try {
  const { session } = await createAgentSession({
    cwd: dir,
    sessionManager: SessionManager.inMemory(dir),
    noTools: "builtin",
  });
  try {
    const registry = session.extensionRunner.getModelRegistry();
    const model = registry.find(provider, modelId);
    if (!model) throw new Error("Configured target model unavailable; no fallback requests made");
    const tool = session.getToolDefinition("pi-a2ui");
    if (!tool) throw new Error("Configured Pi did not load pi-a2ui");
    for (const task of tasks) {
      const context: Parameters<typeof registry.complete>[1] = {
        systemPrompt: `You are a concise coding assistant in Pi. Respect task context and existing workflow constraints. Use the available tools when appropriate. Do not implement before resolving requested unknowns.${skill ? `\nAvailable skill: a2ui-collaboration at ${path}. Use when clarifying coding tasks with independent preferences, concrete alternatives or plan review. Load its SKILL.md when relevant.` : ""}`,
        messages: [{ role: "user", content: task.prompt, timestamp: Date.now() }],
        tools: [
          { name: "pi-a2ui", description: tool.description, parameters: tool.parameters },
          ...(skill
            ? [
                {
                  name: "read",
                  description: "Read an available skill or its bundled JSON example",
                  parameters: Type.Object({ path: Type.String() }),
                },
              ]
            : []),
        ],
      };
      let response = await registry.complete(model, context, {
        maxTokens: 2200,
        maxRetries: 0,
        disableContinuation: true,
        cacheRetention: "none",
        signal: AbortSignal.timeout(30_000),
      });
      if (response.stopReason === "error" || response.stopReason === "aborted")
        throw new Error(
          `Evaluation ${task.id}: provider request failed (${response.stopReason}); no retries`,
        );
      let readSkill = false;
      // Model tool requests are never executed; only these two synthetic reference
      // files are returned as controlled tool-result fixtures, at most two rounds.
      for (let round = 0; skill && round < 2; round++) {
        const read = response.content.find(
          (part) => part.type === "toolCall" && part.name === "read",
        );
        if (read?.type !== "toolCall" || typeof read.arguments.path !== "string") break;
        const requested = read.arguments.path.startsWith("/")
          ? read.arguments.path
          : resolve("skills/a2ui-collaboration", read.arguments.path);
        if (requested !== path && requested !== examplePath) break;
        readSkill ||= requested === path;
        const content = requested === path ? skill : readFileSync(examplePath, "utf8");
        context.messages.push(response, {
          role: "toolResult",
          toolCallId: read.id,
          toolName: "read",
          content: [{ type: "text", text: content }],
          isError: false,
          timestamp: Date.now(),
        });
        response = await registry.complete(model, context, {
          maxTokens: 2200,
          maxRetries: 0,
          disableContinuation: true,
          cacheRetention: "none",
          signal: AbortSignal.timeout(30_000),
        });
        if (response.stopReason === "error" || response.stopReason === "aborted")
          throw new Error(`Evaluation ${task.id}: provider request failed after read; no retries`);
      }
      const calls = response.content.filter((part) => part.type === "toolCall");
      const ui = calls.some((call) => call.name === "pi-a2ui");
      let valid = false,
        escapeHatch = false,
        bound = false,
        returnsAnswers = false;
      const call = calls.find((call) => call.name === "pi-a2ui");
      if (call) {
        try {
          const messages = parseMessages(call.arguments.messages);
          const store = new SurfaceStore();
          store.apply(messages);
          valid = call.arguments.interact === true && store.size > 0;
          const components = store.ids().flatMap((id) => [...store.get(id).components.values()]);
          escapeHatch = components.some(
            (component) =>
              Array.isArray(component.options) &&
              component.options.some(
                (option) =>
                  isRecord(option) &&
                  /інш|other|не знаю|not sure|порад|recommend|unsure/i.test(String(option.label)),
              ),
          );
          const inputs = components.filter((component) =>
            ["TextField", "ChoicePicker", "CheckBox", "Slider", "DateTimeInput"].includes(
              component.component,
            ),
          );
          bound =
            inputs.length > 0 &&
            inputs.every(
              (component) =>
                isRecord(component.value) && typeof component.value["@path"] === "string",
            );
          returnsAnswers = components.some(
            (component) =>
              isRecord(component.action) &&
              isRecord(component.action.event) &&
              isRecord(component.action.event.context) &&
              Object.keys(component.action.event.context).length > 0,
          );
          store.clear();
        } catch {
          /* Invalid generated envelopes are an evaluation failure, never rewritten. */
        }
      }
      const text = response.content
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n");
      const pass = task.ui ? ui && valid && escapeHatch && bound && returnsAnswers : !ui;
      records.push({
        id: task.id,
        pass,
        ui,
        valid,
        escapeHatch,
        bound,
        returnsAnswers,
        readSkill,
        text,
        calls: calls.map((call) => ({ name: call.name, arguments: call.arguments })),
      });
      writeFileSync(
        join(outputDir, `${variant}.json`),
        JSON.stringify({ provider, modelId, variant, synthetic: true, records }, null, 2),
      );
      console.log(
        JSON.stringify({
          id: task.id,
          pass,
          ui,
          valid,
          escapeHatch,
          bound,
          returnsAnswers,
          readSkill,
        }),
      );
    }
  } finally {
    session.dispose();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(
  `${variant}: ${records.filter((record) => record.pass).length}/${records.length} pass; synthetic output only in ${outputDir}/${variant}.json`,
);
if (variant === "skill" && records.some((record) => !record.pass)) process.exitCode = 1;
