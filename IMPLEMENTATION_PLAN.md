# Implementation status

- The 0.1.0 release candidate is complete locally. See `plan.md` for the specification, `AGENTS.md` for maintainer instructions and `docs/delivery-report.md` for release evidence.
- The npm name is `@pratnomenis/pi-a2ui`. Pi registers `/pi-a2ui`, `/a2ui-demo`, `/a2ui-open` and `/a2ui-close`. The bundled collaboration skill describes the agent tool and includes a complete call example.
- The first-commit cleanup archives internal drafts and past verification artifacts. The specification, public guides, protocol fixtures and sanitized demo assets are part of the initial source tree.
- The GitHub CI matrix, tagged release and installation from public npm remain pending.
- Clean-tree verification passed npm ci, check (187 tests), coverage (96.44% lines, 87.04% branches), pack:check, benchmark and native Pi smoke on macOS arm64 with Pi 1.9.1. npm continues to report the previously recorded low-severity Pi/minimatch advisory.
- Final public tool and primary slash command use `pi-a2ui`. The collaboration skill names the scoped package and tool, describes the submitted JSON path and handles cancellation. The system cue points to the skill and the tool description retains protocol guidance. All 187 tests and the installed tarball smoke passed. Pi loaded this tarball alongside `@npm-ken/pi-a2ui@0.1.1` with distinct command and tool names.
- Rewrote the README quick start and checked the Git installation command against public commit 6a6cc28 in an isolated Pi profile. The public commit exposes /a2ui help while the local implementation exposes /pi-a2ui. All README links resolve in both trees.
- Keep docs/ locally. Git ignores it and the npm allowlist ships only the README preview from assets/. Verified npm dry-run contents.
