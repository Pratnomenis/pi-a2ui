import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  constants,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DefaultResourceLoader, SettingsManager } from "@earendil-works/pi-coding-agent";
import { piSmoke } from "./pi-smoke.mjs";

function run(command, args, options = {}) {
  const r = spawnSync(command, args, { encoding: "utf8", timeout: 90_000, ...options });
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")}: ${r.stderr}\n${r.stdout}`);
  return r.stdout;
}
const root = process.cwd();
const { name } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const releaseDir = process.argv[2] ? resolve(process.argv[2]) : undefined;
const temp = mkdtempSync(join(tmpdir(), "pi-a2ui-pack-"));
try {
  run("npm", ["run", "build"]);
  const packOutput = JSON.parse(
    run("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", temp]),
  );
  // npm 12 keys results by package name; npm 10/11 return an array.
  const packed = Array.isArray(packOutput) ? packOutput[0] : packOutput[name];
  assert(packed, "npm pack returned no package metadata");
  const files = new Set(packed.files.map((file) => file.path));
  for (const file of [
    "src/index.ts",
    "dist/index.js",
    "schemas/v1_0/agent_to_renderer.json",
    "catalogs/terminal-v1.json",
    "examples/confirmation.json",
    "skills/a2ui-collaboration/SKILL.md",
    "skills/a2ui-collaboration/clarification.json",
    "LICENSE",
    "README.md",
    "assets/confirmation.svg",
  ])
    assert(files.has(file), `Tarball missing ${file}`);
  assert(
    ![...files].some(
      (file) =>
        file.startsWith("docs/") ||
        file.startsWith("tests/") ||
        file.includes("node_modules") ||
        file.startsWith(".research/") ||
        file.startsWith("artifacts/") ||
        file.startsWith(".superpowers/"),
    ),
    "Development artifacts leaked into package",
  );
  writeFileSync(
    join(temp, "package.json"),
    JSON.stringify({ name: "clean-a2ui-consumer", version: "1.0.0", private: true }),
  );
  run(
    "npm",
    [
      "install",
      join(temp, packed.filename),
      "--omit=dev",
      "--ignore-scripts",
      "--legacy-peer-deps",
      "--no-audit",
      "--no-fund",
      "--prefer-offline",
    ],
    { cwd: temp },
  );
  const pkg = join(temp, "node_modules", name);
  const manifest = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
  assert.deepEqual(manifest.pi.extensions, ["./src/index.ts"]);
  assert.deepEqual(manifest.pi.skills, ["./skills"]);
  const loader = new DefaultResourceLoader({
    cwd: temp,
    agentDir: temp,
    settingsManager: SettingsManager.inMemory({}),
    noExtensions: true,
    noPromptTemplates: true,
    noThemes: true,
    additionalExtensionPaths: [pkg],
  });
  await loader.reload();
  assert.deepEqual(loader.getExtensions().errors, []);
  assert.equal(loader.getExtensions().extensions.length, 1);
  const skills = loader
    .getSkills()
    .skills.filter((skill) => skill.filePath.startsWith(`${pkg}/skills/`));
  assert.deepEqual(
    skills.map((skill) => skill.name),
    ["a2ui-collaboration"],
  );
  assert.equal(skills[0].disableModelInvocation, false);
  const help = run(process.env.PI_BIN ?? "pi", ["-e", pkg, "--help"], {
    cwd: temp,
    env: {
      PATH: process.env.PATH,
      HOME: temp,
      LANG: "en_US.UTF-8",
      PI_CODING_AGENT_DIR: temp,
      PI_OFFLINE: "1",
    },
  });
  assert(help.includes("--a2ui-config"), "Actual Pi CLI did not register packaged extension flag");
  piSmoke(pkg, { scenario: "collaboration" });
  // Local installation modifies only a disposable Pi profile, never user's settings.
  run(process.env.PI_BIN ?? "pi", ["install", resolve(root)], {
    cwd: temp,
    env: {
      PATH: process.env.PATH,
      HOME: temp,
      LANG: "en_US.UTF-8",
      PI_CODING_AGENT_DIR: temp,
      PI_OFFLINE: "1",
    },
  });
  if (releaseDir) {
    mkdirSync(releaseDir, { recursive: true });
    copyFileSync(
      join(temp, packed.filename),
      join(releaseDir, packed.filename),
      constants.COPYFILE_EXCL,
    );
  }
  console.log(
    `PASS: ${packed.filename}; ${files.size} files, ${packed.size} bytes; clean tarball dependency install, public Pi file/package loader, actual CLI flag registration, bundled skill discovery, isolated local directory installation`,
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
