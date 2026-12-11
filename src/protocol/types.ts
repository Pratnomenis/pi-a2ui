export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export interface ComponentDefinition {
  id: string;
  component: string;
  [property: string]: unknown;
}
export interface SurfaceDefinition {
  surfaceId: string;
  catalogId?: string;
  sendDataModel?: boolean;
  components?: ComponentDefinition[];
  dataModel?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}
export type Message = { version: "1.0" } & (
  | { createSurface: SurfaceDefinition }
  | { updateComponents: { surfaceId: string; components: ComponentDefinition[] } }
  | { updateDataModel: { surfaceId: string; path?: string; value: unknown } }
  | { deleteSurface: { surfaceId: string } }
  | {
      callRendererFunction: {
        surfaceId?: string;
        functionCallId: string;
        callFunction: Record<string, unknown>;
      };
    }
  | {
      agentFunctionResponse: {
        functionCallId: string;
        value?: unknown;
        error?: { code: string; message: string };
      };
    }
);
export interface ActionEvent {
  version: "1.0";
  action: {
    name: string;
    surfaceId: string;
    sourceComponentId: string;
    timestamp: string;
    context: Record<string, unknown>;
    userMessage?: string;
  };
}
export type Event =
  | ActionEvent
  | {
      version: "1.0";
      rendererFunctionResponse: {
        functionCallId: string;
        error: { code: string; message: string };
      };
    }
  | { version: "1.0"; error: { code: string; message: string; surfaceId: string; path?: string } };
export const VERSION = "1.0";
export const CATALOG_ID = "urn:pi-a2ui:terminal:1.0";
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
