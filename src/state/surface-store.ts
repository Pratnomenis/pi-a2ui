import { type Configuration, configuration } from "../config/configuration.js";
import { fail } from "../protocol/errors.js";
import type { Event, Message } from "../protocol/types.js";
import { validateMessages } from "../protocol/validator.js";
import { validateComponentGraph } from "./component-graph.js";
import { classifySecrets } from "./secret-bindings.js";
import { setPath } from "./data-binding.js";

import type { Surface } from "./surface.js";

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
  has(id: string): boolean {
    return this.surfaces.has(id);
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
    surface.missing = validateComponentGraph(surface, this.limits.maxDepth);
    const secrets = classifySecrets(surface, this.limits);
    surface.secretPaths = secrets.secretPaths;
    surface.secretKeys = secrets.secretKeys;
    if (!surface.components.has("root")) surface.lifecycle = "created";
    else if (surface.lifecycle !== "waiting") surface.lifecycle = "ready";
  }
  apply(messages: unknown): { changed: string[]; events: Event[] } {
    const validated = validateMessages(messages, this.limits);
    const draft = new Map(this.surfaces);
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
      changed.add(this.applyChange(draft, message));
    }
    this.surfaces = draft;
    for (const id of changed) this.notify(id);
    return { changed: [...changed], events };
  }
  private applyChange(
    draft: Map<string, Surface>,
    message: Exclude<
      Message,
      { callRendererFunction: unknown } | { agentFunctionResponse: unknown }
    >,
  ): string {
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
    const current = draft.get(id);
    if (!current) fail("INTEGRITY_ERROR", "Surface does not exist");
    if ("deleteSurface" in message) draft.delete(id);
    else {
      const surface = { ...current };
      draft.set(id, surface);
      const components =
        "createSurface" in message
          ? message.createSurface.components
          : "updateComponents" in message
            ? message.updateComponents.components
            : undefined;
      if (components?.length) surface.components = new Map(current.components);
      const ids = new Set<string>();
      for (const component of components ?? []) {
        if (ids.has(component.id)) fail("INTEGRITY_ERROR", "Duplicate component ID within message");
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
    return id;
  }
  updateValue(id: string, path: string, value: unknown): void {
    this.apply([{ version: "1.0", updateDataModel: { surfaceId: id, path, value } }]);
  }
  setLifecycle(id: string, lifecycle: Surface["lifecycle"]): void {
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
