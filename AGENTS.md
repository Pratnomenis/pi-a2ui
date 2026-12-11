# pi-a2ui maintainer instructions

Purpose: production-minded Pi extension rendering official A2UI 1.0 in native terminals. Use the local planning files when available. The README and tests describe the public behavior.

Architecture: protocol/security/config independent of Pi; state imports protocol only; renderer/components import public pi-tui; events serialize protocol data; extension alone owns Pi agent lifecycle. No circular imports, browser UI, servers or private APIs.

Use strict TypeScript ESM, no any, no suppressed type errors. Small registry-based component handlers rather than a central component switch. Runtime dependencies must be justified; Pi/typebox are peers, never bundled. Test changes RED→GREEN with Vitest; use actual schema fixtures and real renderer behavior. Never change upstream fixtures to hide failures.

Verification: npm ci; npm run check; npm run test:coverage; npm run pack:check; npm run bench; npm run test:pi. Read actual results; do not claim publication or model interaction without evidence.

Adding components: update terminal catalog generator/support manifest, implement registry handler and controls, tests for bindings/invalid properties/keyboard/narrow Unicode/update/disposal, regenerate documentation. Do not advertise unimplemented props.

Upgrades: consult the local upgrade guides when available; inspect current public declarations/specification; vendor schemas with commit and checksums, keep protocol versions isolated and rerun conformance/security/real Pi/package checks.

Rendering diagnostics: deterministic examples + rendering tests at 40/80/120/200, PI_TUI_WRITE_LOG only in local sessions; never log raw models, secrets or user inputs. Use native width/key utilities, requestRender, focus cursor markers.

Security: untrusted LLM JSON is data; reject dangerous names, oversized/deep graphs and unsafe pointers, strip terminal controls, no downloads/exec/eval. Secret fields never enter logs, persisted state or events. Confirmation UI never substitutes Pi permissions. Cleanup promises/subscriptions/timers once; no session leakage.

Release: consult the local release guide when available. Verify clean tarball loading and exact compatibility baseline; semver + changelog + migration docs for breaking protocol/config changes. No remote pushes/publish without user authorization.

Definition of done: applicable acceptance checks pass with evidence, support matrix matches code, limitations are explicit, no placeholders/critical issues, docs/progress allow resumption. Update the local IMPLEMENTATION_PLAN.md before ending or compaction when present.
