# Changelog

All notable changes will be documented here. The project follows semantic versioning.

## Unreleased

- Rebuilt the project website with Vite, React and TypeScript.
- Added Light, Dark and System themes to the website, with matching previews and a saved preference.
- Made the website header sticky with a frosted-glass background.
- Moved Preferences beside the theme selector and replaced the text button with a gear icon.

## 0.1.2

- Added Steam achievement sets from local cached metadata, with separate Base Game and named-set progress and collapsible achievement lists.
- Made local Steam data the default and clarified what optional Web API access adds.
- Added support for Steam Web API keys from the environment and local `.env` files. Preferences indicates when a key is configured and explains how saved keys are stored and used.
- Added a native right-click editing menu to text fields, including the Steam Web API key field.

## 0.1.0

The first Steam Achievement Studio desktop preview includes a searchable Steam library, completion sorting, locally cached achievement progress, and optional Web API sync.

- Adopted a TypeScript-first Steam integration architecture.
- Added read-only Steam installation, process and library diagnostics.
- Added an opt-in Koffi library-load probe and explicit capability reporting.
- Added the Electron library and game detail views with cached achievement counts, completion sorting and optional Steam artwork and rarity lookups.
- Added native macOS achievement and statistic reads, staged edits, backups and commit verification.
- Added account-scoped snapshots and optional Steam Web API sync with encrypted credential storage.

| Platform            | Download                                         |
| ------------------- | ------------------------------------------------ |
| Windows 64-bit      | `steam-achievement-studio-win-x64.exe`           |
| macOS Apple silicon | `steam-achievement-studio-mac-arm64.dmg`         |
| macOS Intel         | `steam-achievement-studio-mac-x64.dmg`           |
| Linux 64-bit        | `steam-achievement-studio-linux-x86_64.AppImage` |

Native achievement and statistic editing is available on supported macOS systems. Windows and Linux support the library, cached views and optional Steam Web API features. Linux users may need to mark the AppImage executable before opening it.

Windows builds are unsigned. macOS builds are ad-hoc signed and have no Apple notarisation. The release includes SHA-256 download checksums in `SHA256SUMS.txt`.

[Project website](https://manix84.github.io/steam-achievement-studio/)
