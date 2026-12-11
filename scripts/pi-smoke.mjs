import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function piSmoke(extension = resolve("src/index.ts"), options = {}) {
  const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-pty-"));
  try {
    writeFileSync(
      join(dir, "settings.json"),
      JSON.stringify({ radiusIntroShown: true, lastChangelogVersion: "1.9.1" }),
    );
    // Trusted test-only lifecycle probe. No changes to Pi or production UI.
    writeFileSync(
      join(dir, "ready.ts"),
      'export default function(pi) { pi.on("session_start", (_event, ctx) => ctx.ui.notify("A2UI_SMOKE_READY", "info")); }',
    );
    const env = { PATH: process.env.PATH, LANG: "en_US.UTF-8", HOME: dir };
    const result = spawnSync(
      "python3",
      [
        fileURLToPath(new URL("./pi-pty.py", import.meta.url)),
        resolve(extension),
        dir,
        process.env.PI_BIN ?? resolve("node_modules/.bin/pi"),
        options.scenario ?? "confirmation",
        options.recording ? resolve(options.recording) : "",
      ],
      { env, encoding: "utf8", timeout: 30_000, maxBuffer: 2 * 1024 * 1024 },
    );
    if (result.status !== 0) {
      throw new Error(`${result.stdout ?? ""}${result.stderr || result.error || "PTY failed"}`);
    }
    console.log(result.stdout.trim());
    return readFileSync(join(dir, "capture.ansi"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  piSmoke(process.argv[2] ? resolve(process.argv[2]) : undefined, {
    scenario: process.argv[3] ?? "confirmation",
  });
