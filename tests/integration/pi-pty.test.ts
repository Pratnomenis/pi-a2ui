import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { expect, it } from "vitest";

it.skipIf(process.platform === "win32")(
  "clean-profile native Pi routes confirmation, cancellation, resize and reload without model access",
  () => {
    // The old harness inherits its parent environment. This subprocess boundary
    // deliberately supplies no provider keys or user's Pi profile even on RED.
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/pi-smoke.mjs"), resolve("src/index.ts"), "collaboration"],
      {
        env: { PATH: process.env.PATH, LANG: "en_US.UTF-8", PI_BIN: process.env.PI_BIN ?? "pi" },
        encoding: "utf8",
        timeout: 30_000,
      },
    );
    expect(result.status, result.stderr).toBe(0);
    for (const checkpoint of [
      "PASS: startup/status",
      "PASS: confirmation/action",
      "PASS: confirmation/cancel",
      "PASS: resize",
      "PASS: close/reload/status",
      "PASS: collaboration/action",
      "PASS: collaboration/cancel",
      "PASS: cleanup",
    ]) {
      expect(result.stdout).toContain(checkpoint);
    }
    expect(result.stdout + result.stderr).not.toContain("Error: No API key");
    childIsGone(result.stdout);
  },
  30_000,
);

it.skipIf(process.platform === "win32")(
  "native Pi completes repaired demos, read-only viewers and widget close commands",
  () => {
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/pi-smoke.mjs"), resolve("src/index.ts"), "demos"],
      {
        env: { PATH: process.env.PATH, LANG: "en_US.UTF-8", PI_BIN: process.env.PI_BIN ?? "pi" },
        encoding: "utf8",
        timeout: 30_000,
      },
    );
    expect(result.status, result.stderr).toBe(0);
    for (const checkpoint of [
      "PASS: grouped buttons",
      "PASS: quick start configuration submit",
      "PASS: wizard/step2/finish",
      "PASS: recovery/invalid/valid",
      "PASS: extended/date/tabs/modal",
      "PASS: list/widget/close",
      "PASS: dashboard/viewer/return/close",
      "PASS: resize/viewer/scroll/close",
      "PASS: cleanup",
    ])
      expect(result.stdout).toContain(checkpoint);
    childIsGone(result.stdout);
  },
  30_000,
);

it.skipIf(process.platform === "win32")(
  "records actual portable sanitized Pi terminal output",
  () => {
    const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-record-test-"));
    try {
      const file = join(dir, "artifacts", "demo.cast");
      const result = spawnSync(process.execPath, [resolve("scripts/record-demo.mjs"), file], {
        encoding: "utf8",
        timeout: 30_000,
      });
      expect(result.status, result.stderr).toBe(0);
      const rows: unknown[] = readFileSync(file, "utf8")
        .trim()
        .split("\n")
        .map((row) => JSON.parse(row));
      expect(rows[0]).toMatchObject({ version: 2, width: 100, height: 30 });
      let last = 0;
      const text: string[] = [];
      const resizes: string[] = [];
      for (const row of rows.slice(1)) {
        if (!Array.isArray(row) || typeof row[0] !== "number" || typeof row[2] !== "string")
          throw new Error("Invalid asciicast frame");
        expect(row[0]).toBeGreaterThanOrEqual(last);
        last = row[0];
        if (row[1] === "o") text.push(row[2]);
        else if (row[1] === "r") resizes.push(row[2]);
        else throw new Error("Unexpected frame type");
      }
      const plain = stripVTControlCharacters(text.join(""));
      expect(plain).toContain("clarification_submitted");
      expect(plain).toContain("Нічні перевірки");
      expect(plain).not.toContain(resolve("."));
      expect(plain).not.toContain("/Users/");
      expect(plain).not.toContain("\ufffd");
      expect(plain).not.toContain("Error: No API key");
      expect(resizes).toEqual(["40x24", "100x30"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
  30_000,
);

it.skipIf(process.platform === "win32")(
  "a failed recording review never overwrites the destination with raw paths",
  () => {
    const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-record-reject-"));
    try {
      const probe = join(dir, "probe.ts");
      writeFileSync(
        probe,
        'export default function(pi) { pi.on("session_start", (_e, ctx) => ctx.ui.notify("A2UI_SMOKE_READY /Users/unexpected_fixture/private_path", "info")); }',
      );
      const binary = join(dir, "pi-fixture");
      writeFileSync(
        binary,
        `#!/bin/sh\nexec "${resolve("node_modules/.bin/pi")}" "$@" -e "${probe}"\n`,
        { mode: 0o700 },
      );
      const target = join(dir, "public.cast");
      writeFileSync(target, "KEEP_EXISTING_RECORDING");
      const result = spawnSync(process.execPath, [resolve("scripts/record-demo.mjs"), target], {
        env: { PATH: process.env.PATH, PI_BIN: binary },
        encoding: "utf8",
        timeout: 30_000,
      });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("Unredacted local paths remain");
      expect(readFileSync(target, "utf8")).toBe("KEEP_EXISTING_RECORDING");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
  30_000,
);

function childIsGone(text: string): void {
  const pid = /CHILD_PID=(\d+)/.exec(text)?.[1];
  expect(pid, text).toBeDefined();
  expect(() => process.kill(Number(pid), 0)).toThrow();
}

it.skipIf(process.platform === "win32")(
  "native smoke cleans up Pi after a routing/loading error",
  () => {
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/pi-smoke.mjs"), resolve("missing-extension.ts")],
      { env: { PATH: process.env.PATH, LANG: "en_US.UTF-8" }, encoding: "utf8", timeout: 30_000 },
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("PASS: cleanup");
    childIsGone(result.stderr);
  },
  30_000,
);

it.skipIf(process.platform === "win32")(
  "native PTY driver cleans up its child on abort",
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "pi-a2ui-abort-"));
    writeFileSync(
      join(dir, "settings.json"),
      JSON.stringify({ radiusIntroShown: true, lastChangelogVersion: "1.9.1" }),
    );
    writeFileSync(
      join(dir, "ready.ts"),
      'export default function(pi) { pi.on("session_start", (_event, ctx) => ctx.ui.notify("A2UI_SMOKE_READY", "info")); }',
    );
    const child = spawn(
      "python3",
      [
        resolve("scripts/pi-pty.py"),
        resolve("src/index.ts"),
        dir,
        process.env.PI_BIN ?? resolve("node_modules/.bin/pi"),
        "confirmation",
        "",
      ],
      { env: { PATH: process.env.PATH, LANG: "en_US.UTF-8", HOME: dir } },
    );
    let output = "";
    let errors = "";
    let aborted = false;
    child.stdout.on("data", (data: Buffer) => {
      output += data.toString();
      if (!aborted && output.includes("PASS: startup/status")) {
        aborted = true;
        child.kill("SIGTERM");
      }
    });
    child.stderr.on("data", (data: Buffer) => {
      errors += data.toString();
    });
    try {
      const code = await new Promise<number | null>((resolveExit, reject) => {
        const timer = setTimeout(() => {
          child.kill("SIGTERM");
          reject(new Error("Abort checkpoint timed out"));
        }, 15_000);
        child.once("error", (error) => {
          clearTimeout(timer);
          reject(error);
        });
        child.once("close", (status) => {
          clearTimeout(timer);
          resolveExit(status);
        });
      });
      expect(aborted, output + errors).toBe(true);
      expect(code).toBe(1);
      expect(errors).toContain("PTY aborted");
      expect(output).toContain("PASS: cleanup");
      childIsGone(output);
    } finally {
      child.kill("SIGTERM");
      rmSync(dir, { recursive: true, force: true });
    }
  },
  30_000,
);
