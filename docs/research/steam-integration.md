# Steam client integration research

Status: initial feasibility review, 17 December 2026.

## Executive recommendation

Steam Achievement Studio should remain a React and TypeScript Electron application, including its backend and Steam integration. Native Steam access should run inside an isolated TypeScript utility/child process and expose a versioned, Zod-validated protocol to Electron main. The first supported back end should target the locally running Steam client on Windows and Linux, but it must treat that connection as an unstable adapter: the interfaces used by existing achievement managers are not the documented, public cross-game API.

The checked-in TypeScript proof of concept is intentionally read-only. It detects common Steam installations, the Steam process and likely native libraries. An opt-in Koffi probe loads and immediately unloads a discovered library without binding or calling symbols. It reports exact capabilities and does not claim to connect to Steam. The next research gate is a separately reviewed read-only interface experiment on x86-64 Windows and Linux.

## TypeScript and Node library review

### steamworks.js and similar game integrations

[steamworks.js](https://github.com/ceifa/steamworks.js) is a maintained MIT-licensed Node/Electron binding with TypeScript definitions. Its API initialises a Steamworks client for a supplied App ID and is designed for games using their own Steamworks context. It is useful evidence for Electron compatibility, but it does not document the account-wide, arbitrary-owned-game client access SAS needs. Greenworks is older and its principal upstream is no longer maintained. Neither is selected for the cross-game provider without a successful capability experiment.

### Koffi

[Koffi](https://koffi.dev/) is an MIT-licensed Node FFI library. It supports dynamic libraries, primitive and aggregate values, pointers, callbacks, synchronous/asynchronous calls and common platform calling conventions. It publishes prebuilt binaries for x86-64 Windows and Linux, among other targets, so users should not need a compiler merely to install SAS.

Koffi binds C ABI functions well. The difficult Steam interfaces used by achievement managers are C++ objects reached through versioned interfaces and virtual-function tables. Koffi can represent pointers and call function pointers, but it does not discover C++ layouts or make undocumented ABI/version changes safe. Callback calling-convention support is also narrower than forward-call support. Koffi is feasible for exported entry points and potentially manually described vtables, but full Steam compatibility remains unproven.

Koffi 3.x keeps its platform binary in an optional `@koromix/koffi-*` package. Electron Builder must unpack both `koffi` and `@koromix` from ASAR. Packaging must be validated inside the actual child/utility process on Windows and Linux; a development-machine load is insufficient evidence.

## What Valve documents

Valve documents `ISteamUserStats` for a game to read and change that game's stats and achievements. `SetAchievement` changes in-memory state and `StoreStats` persists it; callback completion and a subsequent read are required for meaningful verification. `ResetAllStats` is described as a development-testing operation. The documented API is designed for a title operating in its own application context, not as a general account-wide achievement manager.

Sources:

- [ISteamUserStats](https://partner.steamgames.com/doc/api/ISteamUserStats)
- [Stats and Achievements](https://partner.steamgames.com/doc/features/achievements)
- [Steamworks API overview](https://partner.steamgames.com/doc/sdk/api)

The public Steam Web API and community endpoints can help with public metadata, artwork and global percentages, subject to their terms and availability. They are not a local authenticated write channel and must not be presented as one.

## Existing projects

### Steam Achievement Manager (SAM)

[gibbed/SteamAchievementManager](https://github.com/gibbed/SteamAchievementManager) is the primary Windows reference. It uses internal Steam-client interfaces rather than a supported public manager API. Its source is under the zlib licence. That licence is compatible with studying or adapting code into an MIT project only if its attribution, alteration and notice requirements are retained. No SAM code has been copied into this proof of concept.

### SamRewritten

[PaulCombal/SamRewritten](https://github.com/PaulCombal/SamRewritten) is the strongest current Linux-oriented reference and currently documents Windows and Linux support, a JSON-capable CLI, native/package-manager, Flatpak and Snap Steam discovery, and AppImage/Snap distribution. Its repository is GPL-3.0; copying or linking its implementation into this MIT repository would create licence obligations that need an explicit project decision. Treat it as behavioural research only unless the project changes licensing or obtains separate permission.

Its documented Linux discovery hints are valuable independently: native Steam commonly lives below `~/.steam` or `~/.local/share`, Flatpak below `~/.var/app/com.valvesoftware.Steam`, and Snap below `~/snap/steam`. Sandbox combinations can prevent one package from seeing another.

### Other references

- [SteamAchievementManager-Enhanced](https://github.com/asdfghj1237890/SteamAchievementManager-Enhanced) describes a process-isolated implementation using internal client vtables and local Steam caches. It is a small, recent fork and must be independently validated; its claims are not evidence that an interface will remain stable.
- [SAM's maintained forks](https://github.com/gibbed/SteamAchievementManager/network/members) can reveal breakages after Steam updates, but provenance and licences must be checked commit by commit before adaptation.

## Platform feasibility

### Windows

Steam installation can be detected from the standard Program Files locations and, later, the registry. Running-process detection is stable. The difficult part is internal `steamclient.dll` interface negotiation and schema/stat handling. Interface versions, vtable shapes and 32/64-bit assumptions must be probed defensively. Windows x86-64 is the best first validation target because SAM provides the longest-lived behavioural reference.

### Linux and Steam Deck desktop mode

Native, Flatpak and Snap layouts differ. Library folders are described by Steam configuration rather than a single fixed path. Loading `steamclient.so` across sandbox boundaries may fail even when Steam is running. The bridge should report discovery, library access and client-interface access as separate capabilities. AppImage is a reasonable first packaging experiment for Steam Deck desktop mode, but must be tested on SteamOS rather than inferred from desktop Linux.

### macOS

The local installation and process can be detected and some recent projects claim `steamclient.dylib` access on Apple silicon. This is not enough to advertise support. ABI behaviour, available client interfaces, signing, hardened runtime and notarisation all require native validation. macOS remains investigation-only.

## Proposed provider and process boundary

The TypeScript Steam integration process should expose small domain operations rather than leaking Koffi objects or Steam vtables:

1. `integration.hello` negotiates protocol and implementation versions.
2. `integration.capabilities` reports each read/write feature independently.
3. `steam.detect` reports installation and process state.
4. A later `steam.connect` must negotiate known interface versions and fail closed.
5. User, library, achievement and statistic reads return versioned value objects.
6. Writes require an operation token created from a fresh read, account ID, App ID and desired changes.
7. A commit response is provisional until a separate read-back reports the verified state.

Protocol transport will use Electron utility-process messaging or framed child-process messages; diagnostics remain separate and sanitised. Electron main owns timeouts and supervision. An unknown write outcome must never be retried automatically.

The application-facing `SteamProvider` has native, mock and offline implementations. Only the native implementation communicates with the integration process. Mock mode is always visible and is never an automatic fallback.

## Safety, compatibility and risk register

- Internal Steam-client interfaces are undocumented and can change without notice. Put version checks and fail-closed capability flags around every adapter.
- Some achievements and statistics are server-controlled, protected, increment-only or enforced by game servers. Unknown entries default to read-only.
- `StoreStats` success does not prove the desired server state. Wait for callbacks and read back each changed field.
- Changes may be partial and are not transactional. A backup is a restoration plan, not a guarantee; original unlock times may be impossible to restore.
- Never inject into games, alter game files, bypass anti-cheat or run a write while the target game's safety status is unknown.
- Default known anti-cheat and multiplayer titles to read-only. Do not promise freedom from bans or game-specific penalties.
- Switching Steam accounts invalidates every prepared operation.
- Cache files and VDF/KeyValues data are untrusted inputs. Parse with size/depth limits and never use cache parsing alone as proof of current server state.
- Public metadata requests create network and privacy considerations and must be optional, documented and cacheable.

## Validation plan

Before enabling any write method:

1. Build and exercise the TypeScript diagnostics and isolated integration process on Windows x86-64 and two Linux installation types.
2. Record Steam client build, selected interface versions and every failed negotiation.
3. Prove active-user identity and game discovery against the visible Steam client.
4. Compare achievement/stat reads with Steam for an explicitly selected test game.
5. Add a disabled-by-default write experiment requiring an interactive confirmation phrase, account ID and App ID.
6. Back up, change one writable test achievement, wait for callbacks, read it back, attempt restoration, and read it back again.
7. Document every mismatch; do not convert the experiment into a normal feature until repeatable.

CI must remain mock/read-only. Real-account tests are manual and opt-in.
