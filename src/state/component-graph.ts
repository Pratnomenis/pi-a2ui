import { fail } from "../protocol/errors.js";
import { CATALOG_ID, type ComponentDefinition, isRecord } from "../protocol/types.js";
import { componentSchema } from "../protocol/validator.js";
import type { Surface } from "./surface.js";

/** Structural refs are derived from the official catalog, not guesses about property names. */
function references(component: ComponentDefinition): string[] {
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

export function validateComponentGraph(surface: Surface, maxDepth: number): string[] {
  const active = new Set<string>();
  const depths = new Map<string, number>();
  const missing = new Set<string>();
  const visit = (id: string, depth: number): number => {
    if (depth > maxDepth) fail("RESOURCE_LIMIT", "Component nesting too deep");
    if (active.has(id)) fail("INTEGRITY_ERROR", "Circular component graph");
    const node = surface.components.get(id);
    if (!node) {
      missing.add(id);
      return 1;
    }
    const cached = depths.get(id);
    if (cached !== undefined) {
      if (depth + cached - 1 > maxDepth) fail("RESOURCE_LIMIT", "Component nesting too deep");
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
  return [...missing];
}
