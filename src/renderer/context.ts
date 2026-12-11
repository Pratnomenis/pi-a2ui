import { CURSOR_MARKER } from "@earendil-works/pi-tui";
import type { Configuration } from "../config/configuration.js";
import { sanitizeText } from "../security/safety.js";
import { absolutePath, asBoolean, asText, getPath, resolve } from "../state/data-binding.js";
import type { ControlState } from "../components/controls.js";
import { type ComponentDefinition, isRecord } from "../protocol/types.js";
import type { Surface } from "../state/surface.js";
import type { Frame } from "./layout.js";

export interface RenderContext {
  surface: Surface;
  width: number;
  key: string;
  maxListItems: number;
  control: ControlState;
  focused: boolean;
  value(value: unknown): unknown;
  text(value: unknown): string;
  child(id: string, overrides?: Partial<NodeLocation>): Frame;
  children(value: unknown): { id: string; scope: string; index: number | undefined }[];
  target(frame: Frame, component: ComponentDefinition): Frame;
  errors(component: ComponentDefinition): string[];
  style(kind: "accent" | "dim" | "error" | "text", value: string): string;
}
export type InputOutcome =
  { kind: "redraw" } | { kind: "action" } | { kind: "edit"; value: unknown };

export interface ComponentHandler {
  render(component: ComponentDefinition, ctx: RenderContext): Frame;
  hint?(component: ComponentDefinition, ctx: RenderContext): string;
  input?(
    component: ComponentDefinition,
    data: string,
    ctx: RenderContext,
  ): InputOutcome | undefined;
}

export interface NodeLocation {
  width: number;
  scope: string;
  index: number | undefined;
  modal: string | undefined;
}

interface ContextOptions {
  key: string;
  focused: boolean;
  control: ControlState;
  style: RenderContext["style"] | undefined;
  limits: Pick<Configuration, "maxListItems" | "maxRenderNodes">;
  location: NodeLocation;
  renderChild(id: string, location: NodeLocation): Frame;
}

function validationErrors(
  component: ComponentDefinition,
  evaluate: RenderContext["value"],
): string[] {
  const checks = component["@checks"];
  if (!Array.isArray(checks)) return [];
  const errors: string[] = [];
  for (const check of checks) {
    if (!isRecord(check)) continue;
    try {
      const result = evaluate(check.condition);
      if (asBoolean(result)) continue;
      const message = isRecord(result) ? result.message : undefined;
      errors.push(sanitizeText(asText(message ?? check.message ?? "Validation failed")));
    } catch {
      errors.push(sanitizeText(asText(check.message ?? "Expression error")));
    }
  }
  return errors;
}

export function createContext(
  surface: Surface,
  component: ComponentDefinition,
  options: ContextOptions,
): RenderContext {
  const { key, control, focused, limits, location, renderChild } = options;
  const { width, scope, index, modal } = location;
  const catalogId = (component["@catalogId"] as string | undefined) ?? surface.catalogId;
  const value = (expression: unknown) => resolve(expression, surface.data, scope, index, catalogId);
  return {
    surface,
    width,
    key,
    control,
    focused,
    maxListItems: limits.maxListItems,
    value,
    text: (expression) => sanitizeText(asText(value(expression))),
    child: (id, overrides) => renderChild(id, { ...location, ...overrides }),
    children: (children) => {
      if (Array.isArray(children))
        return children
          .slice(0, limits.maxRenderNodes)
          .filter((id): id is string => typeof id === "string")
          .map((id) => ({ id, scope, index }));
      if (!isRecord(children)) return [];
      const { componentId, path } = children;
      if (typeof componentId !== "string" || typeof path !== "string") return [];
      const collection = absolutePath(path, scope);
      const items = getPath(surface.data, collection);
      if (!Array.isArray(items)) return [];
      return items
        .slice(0, limits.maxListItems)
        .map((_, itemIndex) => ({
          id: componentId,
          scope: `${collection === "/" ? "" : collection}/${itemIndex}`,
          index: itemIndex,
        }));
    },
    target: (frame, target) => {
      const cursorRow = frame.lines.findIndex((line) => line.includes(CURSOR_MARKER));
      return {
        lines: frame.lines,
        targets: [
          { key, component: target, scope, index, modal, row: Math.max(0, cursorRow) },
          ...frame.targets,
        ],
      };
    },
    errors: (target) => validationErrors(target, value),
    style: options.style ?? ((_kind, text) => text),
  };
}
