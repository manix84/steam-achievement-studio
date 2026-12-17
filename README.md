# Steam Achievement Studio

Steam Achievement Studio (SAS) is an early-stage, open-source project exploring a modern, local-first way to view and manage achievements and supported statistics for your own Steam account.

> [!IMPORTANT]
> The desktop preview includes a searchable mock library and a local startup view. The standalone Steam diagnostic detects Steam and can probe library loading. Live account and achievement access are still in development.

## Run the desktop preview

```sh
npm ci
npm run electron:install
npm run dev:mock
```

Mock mode loads sample games and achievements. Use `npm run dev` to scan the local Steam library automatically. Open **Debug** in the header for installation details and to rescan. The library can include tools and shared installations. Steam account ownership and live achievement data require live integration.

Windows, macOS and Linux are desktop targets. The CI matrix covers build and CLI checks. Native Steam access and release installers require separate platform validation.

The header defaults to **Offline** and **System** theme. Turn on **Online** to fill missing artwork as game rows come into view. Only the corresponding App IDs are used in requests to Steam’s public artwork CDN, which requires no API key. Offline mode uses locally cached images or placeholders. Both header preferences are saved in Local Storage.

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
