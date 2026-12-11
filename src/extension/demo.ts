import { readFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isRecord } from "../protocol/types.js";
import type { A2uiController, ToolInput } from "./controller.js";

const examples = [
  "confirmation",
  "configuration",
  "binding",
  "wizard",
  "list",
  "dashboard",
  "extended",
  "recovery",
  "resize",
  "collaboration",
];

function readExample(name: string): string {
  return readFileSync(new URL(`../../examples/${name}.json`, import.meta.url), "utf8");
}

export function registerDemoCommand(pi: ExtensionAPI, controller: A2uiController): void {
  pi.registerCommand("a2ui-demo", {
    description: `Deterministic demo: ${examples.join(", ")}`,
    handler: async (args, ctx) => {
      const name = args.trim() || "confirmation";
      if (!examples.includes(name)) {
        ctx.ui.notify(`Choose: ${examples.join(", ")}`, "error");
        return;
      }
      controller.clear(ctx);
      if (name === "recovery") {
        const invalid = await controller.execute(
          { messages: readExample("invalid") },
          undefined,
          ctx,
        );
        if (!invalid.isError) {
          ctx.ui.notify("Recovery demo failed: invalid input was accepted", "error");
          return;
        }
        ctx.ui.notify(
          `Recovery: rejected invalid input (${invalid.details.code}); opening valid UI`,
          "info",
        );
      }
      const collaboration = name === "collaboration";
      const payload = collaboration
        ? readFileSync(
            new URL("../../skills/a2ui-collaboration/clarification.json", import.meta.url),
            "utf8",
          )
        : readExample(name);
      const asset: unknown = JSON.parse(payload);
      const envelope = collaboration && isRecord(asset) ? asset : undefined;
      const input: ToolInput = {
        messages: envelope ? envelope.messages : asset,
        interact: ctx.mode === "tui" && !["list", "dashboard"].includes(name),
      };
      if (typeof envelope?.surfaceId === "string") input.surfaceId = envelope.surfaceId;
      let result = await controller.execute(input, undefined, ctx, name === "resize");
      if (
        name === "wizard" &&
        result.details.status === "action" &&
        result.details.event?.action.name === "next"
      )
        result = await controller.execute(
          { messages: readExample("wizard-step2"), interact: true, surfaceId: "wizard" },
          undefined,
          ctx,
        );
      const { status, code, event } = result.details;
      const outcome = code ? `${status} (${code})` : status;
      const action = event ? ` · ${event.action.name}` : "";
      const context = event?.action.context;
      const submittedValues = name === "configuration" ? context?.form : context;
      const hasValues = isRecord(submittedValues) && Object.keys(submittedValues).length > 0;
      const payloadPreview = collaboration ? event : hasValues ? submittedValues : undefined;
      const eventPreview = payloadPreview ? `\n${JSON.stringify(payloadPreview, null, 2)}` : "";
      ctx.ui.notify(
        `A2UI demo ${name}: ${outcome}${action}${eventPreview}`,
        result.isError ? "error" : "info",
      );
    },
  });
}
