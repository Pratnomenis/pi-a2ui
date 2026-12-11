import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const basic = JSON.parse(readFileSync("catalogs/basic-v1.json", "utf8"));
const catalogId = "urn:pi-a2ui:terminal:1.0";
const functions = ["required", "length", "numeric", "email", "and", "or", "not"];
const catalog = structuredClone(basic);
catalog.$id = catalogId;
catalog.catalogId = catalogId;
catalog.title = "Pi A2UI Terminal Catalog";
catalog.instructions =
  "Native terminal UI. No resource downloads, browser media, permission grants or external commands. Use JSON Pointer bindings, root ID root, short labels and Columns for narrow screens. Text supports plain text and caption theme; Markdown syntax is displayed literally. Image, Video, AudioPlayer and SVG icons use text fallbacks. Functions are limited to the declared validators and boolean combinators. Use the pi-a2ui tool once per action, then update/reopen.";
for (const name of ["Row", "Column"]) catalog.components[name].properties.justify.enum = ["start"];
catalog.components.Column.properties.align.enum = ["start", "stretch"];
for (const trait of catalog.components.ChoicePicker.allOf)
  if (trait.properties?.displayStyle) trait.properties.displayStyle.enum = ["checkbox"];
catalog.functions = Object.fromEntries(functions.map((name) => [name, basic.functions[name]]));
catalog.$defs.anyFunction = { oneOf: functions.map((name) => ({ $ref: `#/functions/${name}` })) };
writeFileSync("catalogs/terminal-v1.json", `${JSON.stringify(catalog, null, 2)}\n`);
const fallback = new Set(["Image", "Icon", "Video", "AudioPlayer"]);
const notes = {
  Text: "plain text/caption theme; Markdown syntax displayed literally",
  Row: "stacks below 24 columns per child; unweighted button groups pack by content; direct buttons use local directional focus",
  List: "repeated-child layout; no automatic bullets or numbering",
  Tabs: "visible keyboard focus; Left/Right switches the active panel",
  Modal: "in-screen focus-trapped dialog",
  DateTimeInput: "editable ISO date/time text with validation; no calendar popup",
};
writeFileSync(
  "catalogs/support.json",
  `${JSON.stringify(
    {
      protocolVersion: "1.0",
      catalogId,
      components: Object.keys(catalog.components).map((name) => ({
        name,
        support: fallback.has(name) ? "text fallback" : "terminal",
        notes: notes[name] ?? (fallback.has(name) ? "no fetching, drawing or playback" : ""),
      })),
      functions,
    },
    null,
    2,
  )}\n`,
);
const support = JSON.parse(readFileSync("catalogs/support.json", "utf8"));
const rows = [
  ["Component", "Support", "Notes"],
  ...support.components.map((item) => [item.name, item.support, item.notes]),
];
const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
const rowText = (row) =>
  `| ${row.map((cell, column) => cell.padEnd(widths[column])).join(" | ")} |`;
const table = [
  rowText(rows[0]),
  rowText(widths.map((width) => "-".repeat(width))),
  ...rows.slice(1).map(rowText),
].join("\n");
mkdirSync("docs", { recursive: true });
writeFileSync(
  "docs/components.md",
  `# Generated component support\n\nSource: catalogs/support.json; regenerate with npm run catalog:generate.\n\n${table}\n\nFunctions: ${support.functions.join(", ")}. System @index in templates.\n\nOnly A2UI 1.0; catalog ${catalogId}. Row/Column justify=start; Column align=start/stretch; ChoicePicker displayStyle=checkbox. Other Basic Catalog functions and browser media behavior are not advertised. Input selection ranges/mouse/terminal IME and native screen-reader APIs are not verified.\n`,
);
console.log(
  `Generated ${Object.keys(catalog.components).length} components, ${functions.length} functions`,
);
