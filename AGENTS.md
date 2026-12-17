# Repository guidance

- Use Material Design Icons for new UI icons, with SVG icons that inherit `currentColor`.
- Use smooth transitions for meaningful UI changes, with 200 ms as the base duration. Honour `prefers-reduced-motion` and keep routine updates from shifting the layout abruptly.

- Keep application-owned source in TypeScript unless a documented blocker and explicit approval justify native code.
- Treat `docs/research/steam-integration.md` and ADR 0001 as the architecture source of truth.
- Never add or run a real Steam write in normal development or CI. Every real write test requires explicit user approval, an account and App ID check, backup, commit verification and restoration attempt.
- Never silently fall back from native Steam integration to mock data. Label mock and offline modes visibly.
- Keep FFI/native access isolated from Electron main and renderer processes. Do not use a worker thread as the only crash boundary.
- Do not expose raw pointers or FFI types outside `src/steam`.
- Validate cross-process and external data with Zod.
- Use strict TypeScript, British English for user-facing copy, SCSS Modules and accessible HTML.
- Do not bypass anti-cheat, authentication, protected/server-controlled data or account security.
- Preserve unrelated user changes and report only capabilities verified at the relevant runtime layer.
