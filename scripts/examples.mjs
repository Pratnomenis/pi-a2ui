import { mkdirSync, writeFileSync } from "node:fs";
import { format } from "prettier";

const text = (id, value) => ({ id, component: "Text", text: value });
const button = (id, label, name, context = {}) => [
  { id, component: "Button", child: `${id}Label`, action: { event: { name, context } } },
  text(`${id}Label`, label),
];
const create = (surfaceId, components, dataModel = {}) => ({
  version: "1.0",
  createSurface: { surfaceId, catalogId: "urn:pi-a2ui:terminal:1.0", components, dataModel },
});
const confirm = (
  surfaceId = "confirmation",
  title = "Continue with the proposed plan? This is agent-generated UI, not a Pi permission prompt.",
) =>
  create(surfaceId, [
    { id: "root", component: "Column", children: ["title", "actions"] },
    { id: "actions", component: "Row", children: ["confirm", "cancel"] },
    text("title", title),
    ...button("confirm", "Confirm", "confirm"),
    ...button("cancel", "Cancel", "cancel"),
  ]);
const field = (id, label) => ({
  id,
  component: "TextField",
  label,
  value: { "@path": `/form/${id}` },
});
const picker = (id, label, values) => ({
  id,
  component: "ChoicePicker",
  label,
  value: { "@path": `/form/${id}` },
  options: values.map((value) => ({ label: value, value })),
});
const examples = {
  confirmation: [confirm()],
  configuration: [
    create(
      "configuration",
      [
        {
          id: "root",
          component: "Column",
          children: [
            "title",
            "name",
            "framework",
            "version",
            "testing",
            "styling",
            "git",
            "ci",
            "actions",
          ],
        },
        { id: "actions", component: "Row", children: ["submit", "cancel"] },
        text("title", "Project configuration"),
        field("name", "Project name"),
        picker("framework", "Framework", ["None", "Angular", "React", "Vue"]),
        picker("version", "Version", ["Latest", "LTS"]),
        picker("testing", "Tests", ["Vitest", "Jest", "None"]),
        picker("styling", "Styles", ["CSS", "SCSS", "Tailwind"]),
        {
          id: "git",
          component: "CheckBox",
          label: "Initialize Git",
          value: { "@path": "/form/git" },
        },
        { id: "ci", component: "CheckBox", label: "Add CI", value: { "@path": "/form/ci" } },
        ...button("submit", "Submit", "configure", { form: { "@path": "/form" } }),
        ...button("cancel", "Cancel", "cancel"),
      ],
      {
        form: {
          name: "my-project",
          framework: ["None"],
          version: ["Latest"],
          testing: ["Vitest"],
          styling: ["CSS"],
          git: true,
          ci: false,
        },
      },
    ),
  ],
  binding: [
    create(
      "binding",
      [
        { id: "root", component: "Column", children: ["name", "mirror", "submit"] },
        field("name", "Your name"),
        text("mirror", { "@path": "/form/name" }),
        ...button("submit", "Send", "greet", { name: { "@path": "/form/name" } }),
      ],
      { form: { name: "Olena" } },
    ),
  ],
  wizard: [
    create(
      "wizard",
      [
        { id: "root", component: "Column", children: ["title", "name", "next"] },
        text("title", "Step 1 of 2"),
        field("name", "Project name"),
        ...button("next", "Next", "next", { form: { "@path": "/form" } }),
      ],
      { form: { name: "project" } },
    ),
  ],
  list: [
    create(
      "list",
      [
        { id: "root", component: "List", children: { componentId: "item", path: "/items" } },
        text("item", { "@path": "label" }),
      ],
      { items: [{ label: "• First" }, { label: "• Другий" }, { label: "• 第三🙂" }] },
    ),
  ],
  dashboard: [
    create("dashboard", [
      { id: "root", component: "Row", children: ["build", "tests"] },
      { id: "build", component: "Card", child: "buildText" },
      text("buildText", "Build: passed\nDuration: 2 seconds"),
      { id: "tests", component: "Card", child: "testsText" },
      text("testsText", "Tests: passed\nCoverage: measure with npm run test:coverage"),
    ]),
  ],
  extended: [
    create(
      "extended",
      [
        {
          id: "root",
          component: "Tabs",
          tabs: [
            { title: "Controls", child: "controls" },
            { title: "Dialog", child: "modal" },
          ],
        },
        { id: "controls", component: "Column", children: ["slider", "date", "icon"] },
        {
          id: "slider",
          component: "Slider",
          label: "Priority",
          min: 0,
          max: 10,
          steps: 10,
          value: { "@path": "/priority" },
        },
        {
          id: "date",
          component: "DateTimeInput",
          label: "Date (YYYY-MM-DD)",
          enableDate: true,
          value: { "@path": "/date" },
        },
        { id: "icon", component: "Icon", name: "check" },
        { id: "modal", component: "Modal", trigger: "open", content: "dialog" },
        ...button("open", "Open dialog", "ignored"),
        { id: "dialog", component: "Column", children: ["message", "done"] },
        text("message", "Focus stays inside this dialog. Escape returns to the trigger."),
        ...button("done", "Done", "done", {
          priority: { "@path": "/priority" },
          date: { "@path": "/date" },
        }),
      ],
      { priority: 5, date: "2026-12-11" },
    ),
  ],
  recovery: [
    confirm(
      "recovery",
      "Recovery: an invalid A2UI message was rejected without creating a surface. This valid interface still works. Confirm to complete the recovery demo.",
    ),
  ],
  resize: [
    create("resize", [
      { id: "root", component: "Row", children: ["left", "right"] },
      text("left", "Українська: Привіт, світ!\n" + "LongText".repeat(30)),
      text(
        "right",
        "Emoji 🙂👩‍💻 · CJK 世界 · combining é\nResize the terminal; narrow rows stack vertically.",
      ),
    ]),
  ],
};
examples["wizard-step2"] = [
  {
    version: "1.0",
    updateComponents: {
      surfaceId: "wizard",
      components: [
        { id: "root", component: "Column", children: ["title", "finish"] },
        text("title", "Step 2 of 2"),
        ...button("finish", "Finish", "finish", { name: { "@path": "/form/name" } }),
      ],
    },
  },
];
examples.invalid = { version: "0.8", createSurface: { surfaceId: "invalid" } };

mkdirSync("examples", { recursive: true });
for (const [name, payload] of Object.entries(examples)) {
  const json = await format(JSON.stringify(payload, null, 2), { parser: "json", printWidth: 100 });
  writeFileSync(`examples/${name}.json`, json);
}
console.log(`Generated ${Object.keys(examples).length} examples`);
