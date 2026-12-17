# Security policy

Steam Achievement Studio is pre-release and must not yet be used to modify a real account. Please report security issues privately to the repository owner rather than opening a public issue.

The intended security model keeps the renderer sandboxed, exposes a minimal preload API, validates IPC, and isolates native Steam access in a separate process. The project will not collect Steam credentials or authentication tokens, inject into games, or bypass anti-cheat and account protections.
