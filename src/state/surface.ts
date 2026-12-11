import type { ComponentDefinition } from "../protocol/types.js";

type Lifecycle = "created" | "ready" | "waiting" | "completed" | "cancelled";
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
