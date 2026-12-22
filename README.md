# Steam Achievement Studio

Steam Achievement Studio (SAS) is an early-stage, open-source project exploring a modern, local-first way to view and manage achievements and supported statistics for your own Steam account.

> [!IMPORTANT]
> SAS is a source-based desktop preview. Native Steam achievement and statistic reads and commits currently run on macOS. The local library, cached views and optional Steam Web API features are separate from native access.

[Project website](https://manix84.github.io/steam-achievement-studio/) · [Desktop downloads](https://github.com/manix84/steam-achievement-studio/releases/latest)

## Run the desktop preview

```sh
npm ci
npm run electron:install
npm run dev:mock
```

Mock mode loads sample games and achievements. Use `npm run dev` to scan the local Steam library automatically. Click the version in **Preferences** seven times to unlock **Debugging**, where you can view and refresh Steam diagnostics. **Refresh all** reads the local library and cached achievement counts without activating games.

Desktop downloads are available for Windows and Linux x64 and for Apple silicon and Intel Macs. The CI matrix covers build and CLI checks.

The header defaults to **Offline** and **System** theme. Offline uses Steam’s local files and SAS’s saved snapshots. Online fills missing artwork and global unlock percentages from Steam. It can also look up missing achievement counts from public Steam Community data. An optional [Steam Web API key](https://steamcommunity.com/dev/apikey) in **Preferences → Steam** enables owned-game discovery and background achievement-count collection where Steam grants access. SAS keeps keys saved through Preferences in operating-system-backed encrypted storage.

You can also set `STEAM_WEB_API_KEY` in the desktop process environment, in a `.env` file in Electron’s user data directory, or in the project root’s `.env` file during development. A key saved in Preferences takes priority, followed by the process environment, the user data file and the development file. Preferences displays the source without showing the key.

On macOS, open an eligible single-player game in SAS with the Steam game itself closed. Click individual padlocks to stage unlocks and resets. Click linked progress below an achievement’s description to stage a statistic value when it is editable. **Other game statistics** lists stats without a direct achievement link. **Commit changes** shows the batch for confirmation. SAS checks the account, App ID, permissions and original states, saves a backup under `achievement-backups` in the app’s data directory, and verifies each requested change against Steam readback. If an outcome is uncertain, refresh before trying again.

SAS is unofficial and is not affiliated with or endorsed by Valve. Achievement or statistic modification can conflict with individual games' rules. The project will not bypass anti-cheat, protected achievements, authentication or account security.

## Current capabilities

- Searchable installed, previously played and Web API-discovered game library with cached achievement counts.
- Game details with achievement icons, progress, rarity and persisted snapshots.
- Staged achievement and supported statistic edits with native macOS verification.
- Cross-platform Steam installation, process and library diagnostics with an opt-in Koffi load probe.

Read the [Steam integration research](docs/research/steam-integration.md), [architecture decision](docs/architecture/0001-typescript-first-steam-integration.md) and [integration process design](docs/architecture/steam-integration-process.md) for the feasibility findings and next validation gate.

## Build and test

Requirements: Node.js 22.12 or newer. Koffi supplies prebuilt binaries for supported targets; this milestone does not require an application-owned C++ toolchain.

```sh
npm ci
npm run typecheck
npm test
npm run build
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
