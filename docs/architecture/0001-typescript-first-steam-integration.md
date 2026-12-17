# ADR 0001: TypeScript-first Steam integration

- Status: Accepted
- Date: 17 December 2026

## Context

Steam Achievement Studio needs local Steam-client access, process crash isolation and a secure Electron renderer boundary. The original plan assumed an application-owned C++ executable. The project is otherwise an Electron, React and TypeScript application, and maintaining a separate native codebase would increase platform, tooling and packaging costs before its necessity has been demonstrated.

## Decision

Application-owned code will be TypeScript wherever reasonably possible. Steam integration will run in an isolated TypeScript child or Electron utility process and communicate with the Electron main process through a versioned, Zod-validated protocol.

Investigation order is:

1. Maintained Node.js/TypeScript libraries with suitable cross-game capabilities.
2. Koffi bindings to libraries already installed with Steam.
3. Another maintained Node FFI library.
4. A suitably licensed existing native helper.
5. A minimal custom native helper only after documenting a demonstrated blocker and obtaining approval.

The renderer will never load native code. Raw pointers and FFI types will not cross the Steam integration boundary.

## Consequences

- The initial proof of concept is a TypeScript diagnostic, not a custom native executable.
- Koffi's ability to load a library is only a packaging/ABI signal; it does not prove compatibility with Steam's C++ interfaces.
- A fatal native fault remains possible, so FFI belongs in a separate process rather than a worker thread or Electron main.
- The project must independently validate Windows and Linux client interface behaviour before enabling reads or writes.
- A custom native helper is explicitly deferred, not forbidden if later evidence requires it.
