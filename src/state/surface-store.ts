import { type Configuration, configuration } from "../config/configuration.js";
import { fail } from "../protocol/errors.js";
import {
  CATALOG_ID,
  type ComponentDefinition,
  type Event,
  isRecord,
  type Message,
} from "../protocol/types.js";
import { componentSchema, validateMessage } from "../protocol/validator.js";
import { assertSafeJson } from "../security/safety.js";
import { setPath } from "./data-binding.js";

export type Lifecycle =
  "created" | "ready" | "rendering" | "waiting" | "completed" | "cancelled" | "failed" | "disposed";
export interface Surface {
  id: string;
  catalogId: string | undefined;
  sendDataModel: boolean;
  components: Map<string, ComponentDefinition>;
  data: Record<string, unknown>;
  /** Privacy classifications survive component replacement, never surface disposal. */
  secretPaths: string[];
  secretKeys: string[];
  metadata: Record<string, unknown>;
  missing: string[];
  revision: number;
  lifecycle: Lifecycle;
}
/** Structural refs are derived from the official catalog, not guesses about property names. */
export function references(component: ComponentDefinition): string[] {
  const result: string[] = [];
  function visit(schema: unknown, value: unknown): void {
    if (!isRecord(schema)) return;
    if (typeof schema.$ref === "string") {
      const type = schema.$ref.split("/").pop();
      if ((type === "Child" || type === "ComponentId") && typeof value === "string")
        result.push(value);
      if (type === "ChildList") {
        if (Array.isArray(value))
          result.push(...value.filter((item): item is string => typeof item === "string"));
        else if (isRecord(value) && typeof value.componentId === "string")
          result.push(value.componentId);
      }
    }
    if (Array.isArray(schema.allOf)) for (const child of schema.allOf) visit(child, value);
    if (isRecord(schema.properties) && isRecord(value))
      for (const [key, child] of Object.entries(schema.properties)) visit(child, value[key]);
    if (schema.items && Array.isArray(value)) for (const item of value) visit(schema.items, item);
  }
  visit(componentSchema(component.component), component);
  return result;
}
export class SurfaceStore {
  private surfaces = new Map<string, Surface>();
  private listeners = new Map<string, Set<() => void>>();
  readonly limits: Configuration;
  constructor(options: Partial<Configuration> = {}) {
    this.limits = configuration(options);
  }
  get size(): number {
    return this.surfaces.size;
  }
  ids(): string[] {
    return [...this.surfaces.keys()];
  }
  get(id: string): Surface {
    const surface = this.surfaces.get(id);
    if (!surface) fail("INTEGRITY_ERROR", "Surface does not exist");
    return structuredClone(surface);
  }
  subscribe(id: string, listener: () => void): () => void {
    let set = this.listeners.get(id);
    if (!set) {
      set = new Set();
      this.listeners.set(id, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
      if (!set.size) this.listeners.delete(id);
    };
  }
  private notify(id: string): void {
    for (const callback of this.listeners.get(id) ?? []) {
      // A subscriber failure cannot turn a committed transaction into a reported rollback.
      try {
        callback();
      } catch {
        /* Renderer handles failure at its adapter boundary. */
      }
    }
  }
  private validateSurface(surface: Surface): void {
    if (surface.components.size > this.limits.maxComponents)
      fail("RESOURCE_LIMIT", "Maximum components exceeded");
    if (Buffer.byteLength(JSON.stringify(surface.data)) > this.limits.maxDataBytes)
      fail("RESOURCE_LIMIT", "Data model too large");
    const active = new Set<string>();
    const depths = new Map<string, number>();
    const missing = new Set<string>();
    const visit = (id: string, depth: number): number => {
      if (depth > this.limits.maxDepth) fail("RESOURCE_LIMIT", "Component nesting too deep");
      if (active.has(id)) fail("INTEGRITY_ERROR", "Circular component graph");
      const node = surface.components.get(id);
      if (!node) {
        missing.add(id);
        return 1;
      }
      const cached = depths.get(id);
      if (cached !== undefined) {
        if (depth + cached - 1 > this.limits.maxDepth)
          fail("RESOURCE_LIMIT", "Component nesting too deep");
        return cached;
      }
      if ((node["@catalogId"] ?? surface.catalogId) !== CATALOG_ID)
        fail("CATALOG_ERROR", "Explicit terminal catalog identity required");
      active.add(id);
      let height = 1;
      const parentSchema = componentSchema(node.component);
      for (const child of references(node)) {
        const childNode = surface.components.get(child);
        if (childNode) {
          const childSchema = componentSchema(childNode.component);
          if (
            Array.isArray(parentSchema.allowedChildren) &&
            !parentSchema.allowedChildren.includes(childNode.component)
          )
            fail("UNALLOWED_CHILD", "Catalog forbids child");
          if (
            Array.isArray(childSchema.allowedParents) &&
            !childSchema.allowedParents.includes(node.component)
          )
            fail("UNALLOWED_PARENT", "Catalog forbids parent");
        }
        height = Math.max(height, 1 + visit(child, depth + 1));
      }
      active.delete(id);
      depths.set(id, height);
      return height;
    };
    for (const id of surface.components.keys()) visit(id, 1);
    const root = surface.components.get("root");
    if (root) {
      const schema = componentSchema(root.component);
      if (Array.isArray(schema.allowedParents) && !schema.allowedParents.includes("Surface"))
        fail("UNALLOWED_PARENT", "Root cannot mount in Surface");
    }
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
      secretPaths.size + secretKeys.size > this.limits.maxComponents ||
      ((secretPaths.size || secretKeys.size) &&
        Buffer.byteLength(JSON.stringify([[...secretPaths], [...secretKeys]])) >
          this.limits.maxDataBytes)
    )
      fail("RESOURCE_LIMIT", "Secret classification limit exceeded");
    surface.secretPaths = [...secretPaths];
    surface.secretKeys = [...secretKeys];
    surface.missing = [...missing];
    surface.lifecycle = root ? "ready" : "created";
  }
  apply(messages: Message[]): { changed: string[]; events: Event[] } {
    assertSafeJson(messages, this.limits);
    if (!messages.length || messages.length > this.limits.maxPendingMessages)
      fail("RESOURCE_LIMIT", "Invalid message count");
    const validated = messages.map(validateMessage);
    const draft = structuredClone(this.surfaces);
    const changed = new Set<string>();
    const events: Event[] = [];
    for (const message of validated) {
      if ("callRendererFunction" in message) {
        events.push({
          version: "1.0",
          rendererFunctionResponse: {
            functionCallId: message.callRendererFunction.functionCallId,
            error: {
              code: "INVALID_FUNCTION_CALL",
              message: "No agent-callable functions in terminal catalog",
            },
          },
        });
        continue;
      }
      if ("agentFunctionResponse" in message)
        fail("INTEGRITY_ERROR", "No pending agent function request");
      const payload =
        "createSurface" in message
          ? message.createSurface
          : "updateComponents" in message
            ? message.updateComponents
            : "updateDataModel" in message
              ? message.updateDataModel
              : message.deleteSurface;
      const id = payload.surfaceId;
      if (!id || id.length > 256)
        fail("VALIDATION_FAILED", "Surface ID must be nonempty and bounded");
      if ("createSurface" in message) {
        if (draft.has(id)) fail("INTEGRITY_ERROR", "Duplicate surface creation");
        if (draft.size >= this.limits.maxSurfaces)
          fail("RESOURCE_LIMIT", "Maximum active surfaces exceeded");
        draft.set(id, {
          id,
          catalogId: message.createSurface.catalogId,
          sendDataModel: message.createSurface.sendDataModel ?? false,
          components: new Map(),
          data: structuredClone(message.createSurface.dataModel ?? {}),
          secretPaths: [],
          secretKeys: [],
          metadata: structuredClone(message.createSurface.metadata ?? {}),
          missing: [],
          revision: 0,
          lifecycle: "created",
        });
      }
      const surface = draft.get(id);
      if (!surface) fail("INTEGRITY_ERROR", "Surface does not exist");
      if ("deleteSurface" in message) draft.delete(id);
      else {
        const components =
          "createSurface" in message
            ? message.createSurface.components
            : "updateComponents" in message
              ? message.updateComponents.components
              : undefined;
        const ids = new Set<string>();
        for (const component of components ?? []) {
          if (ids.has(component.id))
            fail("INTEGRITY_ERROR", "Duplicate component ID within message");
          ids.add(component.id);
          surface.components.set(component.id, structuredClone(component));
        }
        if ("updateDataModel" in message)
          surface.data = setPath(
            surface.data,
            message.updateDataModel.path ?? "/",
            message.updateDataModel.value,
          );
        surface.revision++;
        this.validateSurface(surface);
      }
      changed.add(id);
    }
    this.surfaces = draft;
    for (const id of changed) this.notify(id);
    return { changed: [...changed], events };
  }
  updateValue(id: string, path: string, value: unknown): void {
    this.apply([{ version: "1.0", updateDataModel: { surfaceId: id, path, value } }]);
  }
  setLifecycle(id: string, lifecycle: Lifecycle): void {
    const surface = this.surfaces.get(id);
    if (surface) surface.lifecycle = lifecycle;
  }
  clear(): void {
    const ids = this.ids();
    this.surfaces.clear();
    for (const id of ids) this.notify(id);
    this.listeners.clear();
  }
}
