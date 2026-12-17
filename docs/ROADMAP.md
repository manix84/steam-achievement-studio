# Implementation roadmap

## Phase 0 — Architecture revision and research (in progress)

- [x] Record the TypeScript-first architecture decision.
- [x] Review documented Steamworks APIs, SAM, SamRewritten, Node libraries and Koffi.
- [x] Define the initial diagnostic protocol and capability model.
- [x] Replace the unvalidated custom C++ assumption with a TypeScript proof of concept.
- [ ] Validate Koffi packaging in an Electron child process on Windows and Linux.

## Phase 1 — TypeScript Steam proof of concept

- [x] Detect common Steam installation locations and the running process.
- [x] Locate likely platform-native Steam libraries.
- [x] Provide an opt-in library-load diagnostic.
- [ ] Negotiate a known local Steam-client interface in read-only mode.
- [ ] Identify the active account and retrieve one explicitly selected game's data.
- [ ] Validate crash isolation and clean resource release.
- [ ] Investigate writes only after read-only validation; require explicit approval for every real test.

## Phase 2 — Electron application foundation

- [x] Launch the React and SCSS Modules desktop preview with Electron Vite.
- [x] Add a sandboxed preload and a sender-checked mode IPC endpoint.
- [ ] Introduce React Router when the preview gains separate pages.
- [ ] Validate structured IPC data with Zod as endpoints are added.
- Run Steam discovery in an Electron utility process with report validation and a timeout. Extend the process as live Steam capabilities are validated.
- Implement native, mock and offline providers and clearly label mock mode.
- Build the accessible application shell.

## Phase 3 — Core functionality

Implement library browsing, achievements, pending changes, confirmation, backups and verified commits.

## Phase 4 — Extended functionality

Implement statistics, restoration planning, audit history, caching and offline browsing.

## Phase 5 — Reliability and polish

Complete diagnostics, accessibility, performance, failure handling, testing and account-switch protection.

## Phase 6 — Packaging and release

Validate native dependency packaging; build signed/unsigned artefacts truthfully; add CI, checksums and release documentation.

## Phase 7 — Extended compatibility

Validate Flatpak Steam and Steam Deck desktop mode. Track Windows, macOS and Linux desktop builds separately from live Steam capability and installer validation on each platform.
