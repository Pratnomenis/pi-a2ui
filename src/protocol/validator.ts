import { readFileSync } from "node:fs";
import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { type Configuration, defaults } from "../config/configuration.js";
import { assertSafeJson } from "../security/safety.js";
import { type DiagnosticIdentity, fail } from "./errors.js";
import { type Event, isRecord, type Message } from "./types.js";

function readSchema(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as Record<
    string,
    unknown
  >;
}
const ajv = new Ajv2020({ strict: false, allErrors: false, unicodeRegExp: true });
addFormats.default(ajv);
const base = "https://a2ui.org/specification/v1_0/";
const catalog = readSchema("../../catalogs/terminal-v1.json");
// Catalog IDs are opaque protocol identifiers. Compile at the envelope's virtual
// catalog.json location so relative common_types.json references stay hierarchical.
ajv.addSchema({ ...catalog, $id: `${base}catalog.json` });
ajv.addSchema(readSchema("../../schemas/v1_0/common_types.json"));
const incoming = ajv.compile(readSchema("../../schemas/v1_0/agent_to_renderer.json"));
const outgoing = ajv.compile(readSchema("../../schemas/v1_0/renderer_to_agent.json"));
const identifier = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u;
const branches = new Map(
  (
    [
      ["createSurface", "CreateSurfaceMessage"],
      ["updateComponents", "UpdateComponentsMessage"],
      ["updateDataModel", "UpdateDataModelMessage"],
      ["deleteSurface", "DeleteSurfaceMessage"],
      ["callRendererFunction", "CallRendererFunctionMessage"],
      ["agentFunctionResponse", "AgentFunctionResponseMessage"],
    ] as const
  ).map(([key, definition]) => [
    key,
    ajv.compile({ $ref: `${base}agent_to_renderer.json#/$defs/${definition}` }),
  ]),
);
const componentValidators = new Map<string, ValidateFunction>();
function identity(
  payload: Record<string, unknown>,
  component?: Record<string, unknown>,
): DiagnosticIdentity {
  return {
    ...(typeof payload.surfaceId === "string" &&
    payload.surfaceId.length <= 256 &&
    identifier.test(payload.surfaceId)
      ? { surfaceId: payload.surfaceId }
      : {}),
    ...(typeof component?.id === "string" &&
    component.id.length <= 256 &&
    identifier.test(component.id)
      ? { componentId: component.id }
      : {}),
  };
}
function errorPath(error: ErrorObject | undefined): string {
  const missing: unknown = error?.params.missingProperty;
  return (
    `${error?.instancePath ?? ""}${error?.keyword === "required" && typeof missing === "string" ? `/${missing.replace(/~/g, "~0").replace(/\//g, "~1")}` : ""}` ||
    "/"
  );
}
/** Diagnose only the selected branch; the complete official schema remains the acceptance gate. */
function invalidMessage(value: unknown): never {
  const keys = isRecord(value)
    ? [...branches.keys()].filter((key) => Object.hasOwn(value, key))
    : [];
  const key = keys.length === 1 ? keys[0] : undefined;
  const payload = key && isRecord(value) && isRecord(value[key]) ? value[key] : {};
  const branch = key ? branches.get(key) : undefined;
  if (branch) branch(value);
  let error = branch?.errors?.[0] ?? incoming.errors?.[0];
  let path = errorPath(error);
  let component: Record<string, unknown> | undefined;
  const match = key ? new RegExp(`^/${key}/components/(\\d+)`).exec(path) : null;
  if (match && Array.isArray(payload.components)) {
    const item: unknown = payload.components[Number(match[1])];
    if (isRecord(item)) {
      component = item;
      if (
        typeof item.component === "string" &&
        isRecord(catalog.components) &&
        Object.hasOwn(catalog.components, item.component)
      ) {
        let validator = componentValidators.get(item.component);
        if (!validator) {
          validator = ajv.compile({ $ref: `${base}catalog.json#/components/${item.component}` });
          componentValidators.set(item.component, validator);
        }
        if (!validator(item)) {
          error = validator.errors?.[0];
          const local = errorPath(error);
          path = `/${key}/components/${match[1]}${local === "/" ? "" : local}`;
        }
      }
    }
  }
  // Ajv prose/params can contain rejected property names. Return only a stable
  // schema keyword, schema-derived pointer and bounded valid identity, never values.
  fail(
    "VALIDATION_FAILED",
    `Invalid A2UI 1.0 message at ${path}; check ${error?.keyword ?? "schema"}`,
    path,
    identity(payload, component),
  );
}

function validateMessageSchema(value: unknown): Message {
  if (!incoming(value)) invalidMessage(value);
  const message = value as Message;
  const components =
    "createSurface" in message
      ? message.createSurface.components
      : "updateComponents" in message
        ? message.updateComponents.components
        : undefined;
  for (const [index, component] of (components ?? []).entries()) {
    if (!identifier.test(component.id)) {
      const key = "createSurface" in message ? "createSurface" : "updateComponents";
      const payload =
        "createSurface" in message
          ? message.createSurface
          : "updateComponents" in message
            ? message.updateComponents
            : {};
      fail(
        "VALIDATION_FAILED",
        "Component ID must be a Unicode identifier",
        `/${key}/components/${index}/id`,
        identity(payload),
      );
    }
  }
  return message;
}

export function validateMessage(value: unknown): Message {
  assertSafeJson(value);
  return validateMessageSchema(value);
}

export function validateMessages(values: unknown, limits: Configuration): Message[] {
  if (!Array.isArray(values)) fail("VALIDATION_FAILED", "Expected an A2UI message batch");
  if (!values.length || values.length > limits.maxPendingMessages)
    fail("RESOURCE_LIMIT", "Invalid message count");
  const needsEnvelopeBudget =
    limits.maxMessageBytes > defaults.maxMessageBytes ||
    limits.maxJsonDepth > defaults.maxJsonDepth ||
    limits.maxNodes > defaults.maxNodes;
  // Keep the default per-envelope caps when a caller raises the batch budget.
  if (needsEnvelopeBudget)
    for (let index = 0; index < values.length; index++) assertSafeJson(values[index]);
  assertSafeJson(values, limits);
  const messages: Message[] = [];
  for (let index = 0; index < values.length; index++)
    messages.push(validateMessageSchema(values[index]));
  return messages;
}
export function validateEvent(value: unknown): Event {
  assertSafeJson(value);
  if (!outgoing(value)) fail("VALIDATION_FAILED", "Invalid A2UI 1.0 renderer event");
  return value as Event;
}
export function componentSchema(name: string): Record<string, unknown> {
  const components = catalog.components;
  if (!isRecord(components) || !isRecord(components[name]))
    fail("VALIDATION_FAILED", "Unknown component");
  return components[name];
}
