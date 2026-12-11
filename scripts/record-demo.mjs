import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { piSmoke } from "./pi-smoke.mjs";

// Actual PTY output only: no invented frames, input secrets or model calls.
const recording = resolve(process.argv[2] ?? "artifacts/collaboration.cast");
const stage = mkdtempSync(join(tmpdir(), "pi-a2ui-record-stage-"));
try {
  const raw = join(stage, "raw.cast");
  piSmoke(undefined, { scenario: "collaboration", recording: raw });
  const rows = readFileSync(raw, "utf8").trim().split("\n").map(JSON.parse);
  // Scrub local filesystem identity, retaining character-cell widths and timing.
  // The synthetic workflow/action data and terminal controls remain unchanged.
  for (const frame of rows.slice(1)) {
    if (frame[1] !== "o") continue;
    for (const prefix of [resolve("."), process.env.HOME, tmpdir()].filter(Boolean)) {
      frame[2] = frame[2].replaceAll(
        prefix,
        "[synthetic]".padEnd(prefix.length, "_").slice(0, prefix.length),
      );
    }
  }
  const text = stripVTControlCharacters(
    rows
      .slice(1)
      .filter((frame) => frame[1] === "o")
      .map((frame) => frame[2])
      .join(""),
  );
  assert(
    !text.includes("/Users/") && !text.includes(resolve(".")),
    "Unredacted local paths remain; recording not safe for distribution",
  );
  assert(!text.includes("Error: No API key"), "Recording encountered a model prompt");
  mkdirSync(dirname(recording), { recursive: true });
  writeFileSync(recording, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
  console.log(`Recorded actual synthetic Pi workflow (local paths sanitized): ${recording}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
