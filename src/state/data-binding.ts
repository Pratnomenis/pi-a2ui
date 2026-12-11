import { fail } from "../protocol/errors.js";
import { CATALOG_ID, isRecord } from "../protocol/types.js";
import { safeKey } from "../security/safety.js";

export function absolutePath(path: string, scope = "/"): string {
  return path.startsWith("/") || path === "" ? path : `${scope === "/" ? "" : scope}/${path}`;
}
function tokens(path: string, scope = "/"): string[] {
  const absolute = absolutePath(path, scope);
  if (absolute === "" || absolute === "/") return [];
  const parts = absolute
    .slice(1)
    .split("/")
    .map((part) => {
      if (/~(?![01])/u.test(part)) fail("INVALID_PATH", "Invalid JSON Pointer escape");
      const token = part.replace(/~1/g, "/").replace(/~0/g, "~");
      safeKey(token);
      return token;
    });
  if (parts.length > 64) fail("RESOURCE_LIMIT", "Data path too deep");
  return parts;
}
export function getPath(data: unknown, path: string, scope = "/"): unknown {
  let node = data;
  for (const token of tokens(path, scope)) {
    if ((isRecord(node) || Array.isArray(node)) && Object.hasOwn(node, token))
      node = (node as Record<string, unknown>)[token];
    else return undefined;
  }
  return node;
}
export function setPath(
  data: Record<string, unknown>,
  path: string,
  value: unknown,
): Record<string, unknown> {
  const parts = tokens(path);
  if (parts.length === 0) {
    if (value === null) return {};
    if (!isRecord(value)) fail("INVALID_PATH", "Root data model must be an object");
    return structuredClone(value);
  }
  const root = structuredClone(data);
  let node: Record<string, unknown> | unknown[] = root;
  for (let i = 0; i < parts.length; i++) {
    const key = parts[i] as string;
    const index = Array.isArray(node) ? Number(key) : undefined;
    if (
      Array.isArray(node) &&
      (!/^(0|[1-9]\d*)$/.test(key) ||
        !Number.isSafeInteger(index) ||
        (index as number) > node.length)
    )
      fail("INVALID_PATH", "Array index must be contiguous and bounded");
    const record = node as Record<string, unknown>;
    if (i === parts.length - 1) {
      if (value === null) {
        if (Array.isArray(node)) node.splice(index as number, 1);
        else delete record[key];
      } else record[key] = structuredClone(value);
    } else {
      if (!isRecord(record[key]) && !Array.isArray(record[key]))
        record[key] = /^(0|[1-9]\d*)$/.test(parts[i + 1] ?? "") ? [] : {};
      node = record[key] as Record<string, unknown> | unknown[];
    }
  }
  return root;
}
export function asBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (isRecord(value) && typeof value.valid === "boolean") return value.valid;
  if (typeof value === "string") return value.toLowerCase() === "true";
  if (typeof value === "number") return value !== 0;
  return false;
}
export function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
export function resolve(
  value: unknown,
  data: unknown,
  scope = "/",
  index?: number,
  catalogId: string | undefined = CATALOG_ID,
  depth = 0,
): unknown {
  if (depth > 32) fail("EXPRESSION_ERROR", "Expression nesting exceeded");
  const next = (child: unknown) => resolve(child, data, scope, index, catalogId, depth + 1);
  if (Array.isArray(value)) return value.map(next);
  if (!isRecord(value)) return value;
  if (typeof value["@path"] === "string") return getPath(data, value["@path"], scope);
  if (typeof value["@call"] === "string") {
    const name = value["@call"];
    const args = isRecord(value.args) ? value.args : {};
    if (name === "@index") {
      if (index === undefined) fail("EXPRESSION_ERROR", "@index requires collection scope");
      return index + Number(next(args.offset) ?? 0);
    }
    if ((value.catalogId ?? catalogId) !== CATALOG_ID)
      fail("EXPRESSION_ERROR", "Unknown function catalog");
    const v = next(args.value);
    const min = args.min === undefined ? -Infinity : Number(next(args.min));
    const max = args.max === undefined ? Infinity : Number(next(args.max));
    const functions: Record<string, () => unknown> = {
      required: () => ({
        valid: v !== undefined && v !== null && v !== "" && (!Array.isArray(v) || v.length > 0),
      }),
      length: () => ({
        valid: typeof v === "string" && [...v].length >= min && [...v].length <= max,
      }),
      numeric: () => ({
        valid: typeof v === "number" && Number.isFinite(v) && v >= min && v <= max,
      }),
      email: () => ({
        valid: typeof v === "string" && v.length <= 4096 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(v),
      }),
      and: () =>
        (Array.isArray(args.values) ? args.values : []).every((item) => asBoolean(next(item))),
      or: () =>
        (Array.isArray(args.values) ? args.values : []).some((item) => asBoolean(next(item))),
      not: () => !asBoolean(v),
    };
    const fn = Object.hasOwn(functions, name) ? functions[name] : undefined;
    if (!fn) fail("EXPRESSION_ERROR", "Function not implemented in terminal catalog");
    return fn();
  }
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (/^@([^@]|$)/.test(key)) fail("EXPRESSION_ERROR", "Unknown protocol directive");
    const decoded = key.startsWith("@@") ? key.slice(1) : key;
    safeKey(decoded);
    result[decoded] = next(child);
  }
  return result;
}
