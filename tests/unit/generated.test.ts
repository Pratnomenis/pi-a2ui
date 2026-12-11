import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { it, expect } from "vitest";

it("reproduces the checked-in terminal catalog, support manifest and examples", () => {
  const cwd = mkdtempSync(join(tmpdir(), "pi-a2ui-generated-"));
  try {
    mkdirSync(join(cwd, "catalogs"));
    copyFileSync("catalogs/basic-v1.json", join(cwd, "catalogs/basic-v1.json"));
    for (const script of ["catalog", "examples"])
      execFileSync(process.execPath, [resolve(`scripts/${script}.mjs`)], { cwd });
    for (const folder of ["catalogs", "examples"]) {
      const files = readdirSync(join(cwd, folder)).sort();
      expect(files).toEqual(readdirSync(folder).sort());
      for (const file of files) {
        const path = join(folder, file);
        const expected = readFileSync(join(cwd, path), "utf8");
        expect(readFileSync(path, "utf8").replaceAll("\r\n", "\n"), path).toBe(
          expected.replaceAll("\r\n", "\n"),
        );
      }
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
