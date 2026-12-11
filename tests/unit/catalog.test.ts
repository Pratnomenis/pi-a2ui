import { expect, it } from "vitest";
import { validateMessage } from "../../src/protocol/validator.js";
import { create } from "../helpers/fixtures.js";

it("terminal catalog refuses layout/style options it does not implement", () => {
  for (const component of [
    { id: "root", component: "Column", children: [], justify: "center" },
    { id: "root", component: "Column", children: [], align: "end" },
    { id: "root", component: "Row", children: [], justify: "spaceAround" },
    { id: "root", component: "ChoicePicker", options: [], value: [], displayStyle: "chips" },
  ])
    expect(() => validateMessage(create("main", [component]))).toThrow();
});
