import type { ActionEvent, ComponentDefinition } from "../protocol/types.js";
import { isRecord } from "../protocol/types.js";
import { validateEvent } from "../protocol/validator.js";
import { asText, resolve, setPath } from "../state/data-binding.js";
import type { Surface } from "../state/surface-store.js";

export interface InteractionResult {
  status: "action" | "cancelled";
  event?: ActionEvent;
  reason?: string;
  metadata?: { a2uiRendererDataModel: { version: "1.0"; surfaces: Record<string, unknown> } };
}
export function redactedModel(surface: Surface): Record<string, unknown> {
  let data = structuredClone(surface.data);
  // Relative bindings can occur in many template instances. Redact their leaf
  // keys conservatively throughout the model, including arrays, not just scope '/'.
  const relativeSecrets = new Set(surface.secretKeys);
  // Walk actual model keys as well: server data can contain credentials not attached to controls.
  function redact(node: unknown): void {
    if (Array.isArray(node)) {
      for (const value of node) redact(value);
    } else if (isRecord(node))
      for (const [key, value] of Object.entries(node)) {
        if (relativeSecrets.has(key) || /password|secret|credential|api[_-]?key|token/i.test(key))
          node[key] = "[REDACTED]";
        else redact(value);
      }
  }
  redact(data);
  for (const path of surface.secretPaths) data = setPath(data, path, "[REDACTED]");
  return data;
}
export function actionResult(
  surface: Surface,
  component: ComponentDefinition,
  scope = "/",
  index?: number,
): InteractionResult {
  if (!isRecord(component.action) || !isRecord(component.action.event))
    throw new Error("No event action");
  const event = component.action.event;
  const model = redactedModel(surface);
  const resolved = resolve(event.context ?? {}, model, scope, index, surface.catalogId);
  const context: unknown = JSON.parse(
    JSON.stringify(resolved, (_key, value: unknown) => (value === undefined ? null : value)),
  );
  const action: ActionEvent = {
    version: "1.0",
    action: {
      name: asText(event.name),
      surfaceId: surface.id,
      sourceComponentId: component.id,
      timestamp: new Date().toISOString(),
      context: isRecord(context) ? context : {},
    },
  };
  if (event.userMessage !== undefined)
    action.action.userMessage = asText(
      resolve(event.userMessage, model, scope, index, surface.catalogId),
    );
  validateEvent(action);
  const result: InteractionResult = { status: "action", event: action };
  if (surface.sendDataModel)
    result.metadata = {
      a2uiRendererDataModel: { version: "1.0", surfaces: { [surface.id]: model } },
    };
  return result;
}
