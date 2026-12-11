import { fail } from "../protocol/errors.js";
import { isRecord } from "../protocol/types.js";

export const defaults = {
  enabled: true,
  debug: false,
  maxSurfaces: 10,
  maxComponents: 500,
  maxDepth: 32,
  maxMessageBytes: 1_048_576,
  maxDataBytes: 1_048_576,
  maxPendingMessages: 100,
  maxListItems: 100,
  maxRenderNodes: 2000,
  maxJsonDepth: 64,
  maxNodes: 50_000,
  interactionTimeoutMs: 0,
  fallback: true,
  theme: true,
} as const;
export type Configuration = {
  [K in keyof typeof defaults]: (typeof defaults)[K] extends boolean ? boolean : number;
};
export function configuration(input: unknown = {}): Configuration {
  if (!isRecord(input)) fail("CONFIGURATION_ERROR", "Configuration must be an object");
  const result: Configuration = { ...defaults };
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(defaults, key)) fail("CONFIGURATION_ERROR", `Unknown option: ${key}`);
    const name = key as keyof Configuration;
    const sample = defaults[name];
    if (typeof sample === "boolean") {
      if (typeof value !== "boolean") fail("CONFIGURATION_ERROR", `${key} must be boolean`);
    } else if (
      typeof value !== "number" ||
      !Number.isSafeInteger(value) ||
      value < (key === "interactionTimeoutMs" ? 0 : 1) ||
      value > 100_000_000
    ) {
      fail("CONFIGURATION_ERROR", `${key} must be a bounded positive integer`);
    }
    Object.assign(result, { [key]: value });
  }
  return result;
}
