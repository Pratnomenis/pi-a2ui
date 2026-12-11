import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { register } from "./extension/register.js";

export default function a2ui(pi: ExtensionAPI): void {
  register(pi);
}
