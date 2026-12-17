# Steam Achievement Studio

Steam Achievement Studio (SAS) is an early-stage, open-source project exploring a modern, local-first way to view and manage achievements and supported statistics for your own Steam account.

> [!IMPORTANT]
> The application is not functional yet. The current milestone is a read-only TypeScript Steam integration proof of concept. It detects Steam, but does **not** connect to an account, read achievements or modify anything.

SAS is unofficial and is not affiliated with or endorsed by Valve. Achievement or statistic modification can conflict with individual games' rules. The project will not bypass anti-cheat, protected achievements, authentication or account security.

## Current milestone

- TypeScript-based cross-platform diagnostic
- Versioned, Zod-validated capability document
- Steam installation and process detection on Windows, Linux and macOS
- Steam native-library discovery and an explicitly opt-in Koffi load probe
- Explicit capability discovery with every unimplemented feature reported as unavailable
- No credentials, hosted service, telemetry or write operations

Read the [Steam integration research](docs/research/steam-integration.md), [architecture decision](docs/architecture/0001-typescript-first-steam-integration.md) and [integration process design](docs/architecture/steam-integration-process.md) for the feasibility findings and next validation gate.

## Build the proof of concept

Requirements: Node.js 22.12 or newer. Koffi supplies prebuilt binaries for supported targets; this milestone does not require an application-owned C++ toolchain.

```sh
npm install
npm run typecheck
npm test
```

Run the read-only diagnostic:

```sh
npm run steam:diagnostics
```

Library loading is disabled by default because it crosses the native boundary. To opt into loading and immediately unloading the discovered Steam library without calling any symbols:

```sh
npm run steam:diagnostics:probe
```

## Licence

Project-authored source is available under the [MIT Licence](LICENSE). Upstream projects discussed in the research document retain their own licences; no upstream integration code has been copied into this milestone.
