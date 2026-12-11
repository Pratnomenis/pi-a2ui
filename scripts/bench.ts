import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { arch, cpus, platform } from "node:os";
import { performance } from "node:perf_hooks";
import { stripVTControlCharacters } from "node:util";
import { parseMessages } from "../src/protocol/parser.js";
import type { ComponentDefinition, Message } from "../src/protocol/types.js";
import { validateMessage } from "../src/protocol/validator.js";
import { TerminalRenderer } from "../src/renderer/renderer.js";
import { SurfaceStore } from "../src/state/surface-store.js";

function sample(operation: () => void): number {
  for (let i = 0; i < 5; i++) operation();
  const values: number[] = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    operation();
    values.push(performance.now() - start);
  }
  values.sort((a, b) => a - b);
  return Number((values[10] ?? 0).toFixed(3));
}
const rows: Record<string, number>[] = [];
for (const count of [10, 50, 100, 500]) {
  const components: ComponentDefinition[] = [
    {
      id: "root",
      component: "Column",
      children: Array.from({ length: count - 1 }, (_, i) => `field_${i}`),
    },
    ...Array.from({ length: count - 1 }, (_, i) => ({
      id: `field_${i}`,
      component: "TextField",
      label: `Field ${i} · Українська 🙂`,
      value: { "@path": `/field_${i}` },
    })),
  ];
  const message: Message = {
    version: "1.0",
    createSurface: { surfaceId: "bench", catalogId: "urn:pi-a2ui:terminal:1.0", components },
  };
  const source = JSON.stringify([message]);
  const store = new SurfaceStore();
  store.apply([message]);
  const renderer = new TerminalRenderer(store, "bench", { height: () => 24 });
  renderer.render(80);
  rows.push({
    components: count,
    parseMs: sample(() => {
      parseMessages(source);
    }),
    validateMs: sample(() => {
      validateMessage(message);
    }),
    createMs: sample(() => {
      const s = new SurfaceStore();
      s.apply([message]);
      s.clear();
    }),
    renderMs: sample(() => {
      renderer.render(80);
    }),
    updateMs: sample(() => {
      store.updateValue("bench", "/other", 1);
    }),
    inputMs: sample(() => {
      renderer.handleInput("x");
    }),
  });
  renderer.dispose();
  store.clear();
}
const listStore = new SurfaceStore();
listStore.apply([
  {
    version: "1.0",
    createSurface: {
      surfaceId: "list",
      catalogId: "urn:pi-a2ui:terminal:1.0",
      components: [
        { id: "root", component: "List", children: { componentId: "item", path: "/items" } },
        { id: "item", component: "Text", text: { "@path": "name" } },
      ],
      dataModel: { items: Array.from({ length: 10_000 }, (_, i) => ({ name: `Item ${i}` })) },
    },
  },
]);
const listRenderer = new TerminalRenderer(listStore, "list");
const listMs = sample(() => {
  listRenderer.render(80);
});
listRenderer.dispose();
listStore.clear();
const before = process.memoryUsage().heapUsed;
const start = performance.now();
for (let i = 0; i < 200; i++) {
  const s = new SurfaceStore();
  s.apply([
    {
      version: "1.0",
      createSurface: {
        surfaceId: "cycle",
        catalogId: "urn:pi-a2ui:terminal:1.0",
        components: [{ id: "root", component: "Text", text: "Cycle" }],
      },
    },
  ]);
  const r = new TerminalRenderer(s, "cycle");
  r.render(80);
  r.dispose();
  s.clear();
  if (s.size) throw new Error("Leaked active surface");
}
const report = {
  date: new Date().toISOString(),
  node: process.version,
  platform: platform(),
  arch: arch(),
  cpu: cpus()[0]?.model,
  samples: 20,
  warmup: 5,
  statistic: "median milliseconds",
  rows,
  bounded10000ItemListMs: listMs,
  disposeCycles: 200,
  disposeTotalMs: Number((performance.now() - start).toFixed(3)),
  heapDeltaBytes: process.memoryUsage().heapUsed - before,
  notes:
    "Heap delta without forced GC is not a leak proof. Input includes native render, reactive validation/store commit and invalidation; no actual terminal I/O measured.",
};
mkdirSync("docs/assets", { recursive: true });
writeFileSync("docs/performance.json", `${JSON.stringify(report, null, 2)}\n`);
const demoStore = new SurfaceStore();
demoStore.apply(parseMessages(readFileSync("examples/confirmation.json", "utf8")));
const demo = new TerminalRenderer(demoStore, "confirmation");
const captured = demo.render(80).map(stripVTControlCharacters).join("\n");
demo.dispose();
demoStore.clear();
writeFileSync("docs/assets/confirmation.txt", `${captured}\n`);
const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const lines = captured.split("\n");
writeFileSync(
  "assets/confirmation.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${lines.length * 23 + 32}" viewBox="0 0 900 ${lines.length * 23 + 32}"><title>Captured A2UI terminal confirmation rendering</title><rect width="100%" height="100%" fill="#161a22"/><g fill="#dbe4ee" font-family="monospace" font-size="15">${lines.map((line, i) => `<text x="16" y="${28 + i * 23}" xml:space="preserve">${escapeXml(line)}</text>`).join("")}</g></svg>\n`,
);
console.log(JSON.stringify(report, null, 2));
