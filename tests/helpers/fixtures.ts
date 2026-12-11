import type { ComponentDefinition, Message } from "../../src/protocol/types.js";

export const CATALOG = "urn:pi-a2ui:terminal:1.0";
export const text = (id: string, value: unknown = "Hello"): ComponentDefinition => ({
  id,
  component: "Text",
  text: value,
});
export const create = (
  surfaceId = "main",
  components: ComponentDefinition[] = [text("root")],
  dataModel: Record<string, unknown> = {},
): Message => ({
  version: "1.0",
  createSurface: { surfaceId, catalogId: CATALOG, components, dataModel },
});
export const update = (value: unknown, path = "/", surfaceId = "main"): Message => ({
  version: "1.0",
  updateDataModel: { surfaceId, path, value },
});
export const form = (): Message =>
  create(
    "main",
    [
      {
        id: "root",
        component: "Column",
        children: ["name", "mirror", "agree", "choice", "submit"],
      },
      { id: "name", component: "TextField", label: "Name", value: { "@path": "/name" } },
      text("mirror", { "@path": "/name" }),
      { id: "agree", component: "CheckBox", label: "Agree", value: { "@path": "/agree" } },
      {
        id: "choice",
        component: "ChoicePicker",
        options: [
          { label: "A", value: "a" },
          { label: "B", value: "b" },
        ],
        value: { "@path": "/choice" },
      },
      {
        id: "submit",
        component: "Button",
        child: "submitLabel",
        action: {
          event: {
            name: "submit",
            context: {
              name: { "@path": "/name" },
              agree: { "@path": "/agree" },
              choice: { "@path": "/choice" },
            },
          },
        },
      },
      text("submitLabel", "Submit"),
    ],
    { name: "", agree: false, choice: [] },
  );
