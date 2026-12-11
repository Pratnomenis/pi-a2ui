import { expect, it } from "vitest";
import { actionResult } from "../../src/events/action.js";
import { SurfaceStore } from "../../src/state/surface-store.js";
import { create, text } from "../helpers/fixtures.js";

it("resolves userMessage against current redacted data and refuses components without event actions", () => {
  const store = new SurfaceStore();
  const message = create(
    "main",
    [
      {
        id: "root",
        component: "Button",
        child: "label",
        action: {
          event: {
            name: "send",
            userMessage: { "@path": "/message" },
            context: { credentials: { "@path": "/credentials" } },
          },
        },
      },
      text("label", "Send"),
    ],
    { message: "Submitted safely", credentials: { token: "do-not-leak" } },
  );
  store.apply([message]);
  const surface = store.get("main");
  const button = surface.components.get("root");
  if (!button) throw new Error("Missing fixture button");
  expect(actionResult(surface, button)).toMatchObject({
    status: "action",
    event: {
      version: "1.0",
      action: { userMessage: "Submitted safely", context: { credentials: "[REDACTED]" } },
    },
  });
  expect(() => actionResult(surface, text("label"))).toThrow("No event action");
  store.clear();
});
