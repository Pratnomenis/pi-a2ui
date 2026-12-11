import type { Configuration } from "../config/configuration.js";
import { fail } from "../protocol/errors.js";
import { isRecord } from "../protocol/types.js";
import type { Surface } from "./surface.js";

export function classifySecrets(surface: Surface, limits: Configuration) {
  const secretPaths = new Set(surface.secretPaths);
  const secretKeys = new Set(surface.secretKeys);
  for (const component of surface.components.values()) {
    if (
      component.component !== "TextField" ||
      component.variant !== "obscured" ||
      !isRecord(component.value)
    )
      continue;
    const path = component.value["@path"];
    if (typeof path !== "string") continue;
    if (path.startsWith("/")) secretPaths.add(path);
    else secretKeys.add((path.split("/").pop() ?? "").replace(/~1/g, "/").replace(/~0/g, "~"));
  }
  if (
    secretPaths.size + secretKeys.size > limits.maxComponents ||
    ((secretPaths.size || secretKeys.size) &&
      Buffer.byteLength(JSON.stringify([[...secretPaths], [...secretKeys]])) > limits.maxDataBytes)
  )
    fail("RESOURCE_LIMIT", "Secret classification limit exceeded");
  return { secretPaths: [...secretPaths], secretKeys: [...secretKeys] };
}
