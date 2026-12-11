# Contributing

Read AGENTS.md, IMPLEMENTATION_PLAN.md first. Use Node >=22.19.0 and npm ci. Keep changes focused, strict ESM TypeScript, no any/type suppressions or private Pi APIs. Do not introduce browser UI, servers, generated-code execution or unnecessary dependencies.

Use behavioral RED→GREEN tests with Vitest and independently derived expected output/events. Keep official fixtures unchanged with checksums. Prefer extending existing tests; test resource limits, cancellation/disposal, Unicode/narrow widths and malformed recovery for every feature.

Use `npm run format` to apply Prettier to source, tests, scripts and project configs. `npm run check` verifies ESLint and Prettier alongside types, tests and build.

Before a PR: npm run check, test:coverage, pack:check and relevant benchmark/real Pi checks. Do not claim PTY/model/platform verification from mocks. Update support catalog/manifest/docs, ADRs, CHANGELOG and compatibility evidence. Use semantic commits; no raw credentials/caches/terminal transcripts.

Run `npm run catalog:generate` after component changes. Releases require explicit maintainer authorization. Report security privately according to SECURITY.md, not in a public issue with secret inputs.
