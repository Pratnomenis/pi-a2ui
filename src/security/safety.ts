import { type Configuration, configuration } from "../config/configuration.js";
import { fail } from "../protocol/errors.js";

export function safeKey(key: string): void {
  if (key === "__proto__" || key === "constructor" || key === "prototype")
    fail("UNSAFE_INPUT", "Unsafe property name");
}
/** Inspect before recursive validators/cloning; bound time, stack and serialized bytes. */
export function assertSafeJson(value: unknown, options: Partial<Configuration> = {}): void {
  const limits = configuration(options);
  let nodes = 0;
  let bytes = 0;
  const active = new WeakSet<object>();
  function walk(node: unknown, depth: number): void {
    if (++nodes > limits.maxNodes || depth > limits.maxJsonDepth)
      fail("RESOURCE_LIMIT", "JSON complexity limit exceeded");
    if (node === null || typeof node === "boolean") bytes += 5;
    else if (typeof node === "number" && Number.isFinite(node)) bytes += String(node).length;
    else if (typeof node === "string") bytes += Buffer.byteLength(JSON.stringify(node));
    else if (typeof node === "object" && node !== null) {
      if (active.has(node)) fail("UNSAFE_INPUT", "Circular JSON input");
      if (
        !Array.isArray(node) &&
        Object.getPrototypeOf(node) !== Object.prototype &&
        Object.getPrototypeOf(node) !== null
      )
        fail("UNSAFE_INPUT", "Only plain JSON objects accepted");
      active.add(node);
      bytes += 2;
      for (const [key, child] of Object.entries(node)) {
        safeKey(key);
        bytes += Buffer.byteLength(JSON.stringify(key)) + 2;
        walk(child, depth + 1);
      }
      active.delete(node);
    } else fail("UNSAFE_INPUT", "Non-JSON value rejected");
    if (bytes > limits.maxMessageBytes) fail("RESOURCE_LIMIT", "Maximum message size exceeded");
  }
  walk(value, 0);
}
/** Strip complete escape sequences before stray control bytes, including OSC clipboard. */
export function sanitizeText(text: string): string {
  /* eslint-disable no-control-regex -- Terminal sanitization intentionally matches control bytes. */
  return text
    .replace(/(?:\x1b\]|\x9d)[\s\S]*?(?:\x07|\x1b\\|\x9c|$)/g, "")
    .replace(/(?:\x1b\[|\x9b)[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b[PX^_][\s\S]*?(?:\x1b\\|$)/g, "")
    .replace(/\x1b[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\t/g, "    ");
  /* eslint-enable no-control-regex */
}

export function sanitizeInlineText(text: string): string {
  return sanitizeText(text).replace(/\n/g, " ");
}
