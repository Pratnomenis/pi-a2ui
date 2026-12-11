import type { ControlState } from "../components/controls.js";
import type { ComponentDefinition } from "../protocol/types.js";
import type { Surface } from "../state/surface-store.js";
import type { Frame } from "./layout.js";

export interface RenderContext {
  surface: Surface;
  width: number;
  scope: string;
  index: number | undefined;
  key: string;
  modal: string | undefined;
  maxListItems: number;
  control: ControlState;
  focused: boolean;
  value(value: unknown): unknown;
  text(value: unknown): string;
  child(id: string, width?: number, scope?: string, index?: number, modal?: string): Frame;
  children(value: unknown): { id: string; scope: string; index: number | undefined }[];
  target(frame: Frame, component: ComponentDefinition): Frame;
  errors(component: ComponentDefinition): string[];
  style(kind: "accent" | "dim" | "error" | "text", value: string): string;
}
export interface ComponentHandler {
  render(component: ComponentDefinition, ctx: RenderContext): Frame;
  hint?(component: ComponentDefinition, ctx: RenderContext): string;
  input?(
    component: ComponentDefinition,
    data: string,
    ctx: RenderContext,
  ): { value?: unknown; action?: boolean; modal?: string; handled: boolean };
}
