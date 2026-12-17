# Steam integration process

Steam integration will run as TypeScript in a dedicated Electron `utilityProcess` or Node child process. It is not part of the renderer and will not be loaded into Electron's main process. This boundary protects the application from fatal failures in FFI or undocumented Steam-client interfaces.

The current proof of concept is a standalone diagnostic command. It emits a single Zod-validated JSON capability document. Phase 2 will wrap this functionality in a request/response protocol with:

- a negotiated protocol version;
- unique request and operation identifiers;
- Zod schemas for requests, results and structured errors;
- deadlines and cancellation where the underlying operation supports it;
- process exit and crash detection;
- capability discovery and clean shutdown;
- account and App ID binding for prepared changes.

Standard output will be reserved for protocol messages and standard error for sanitised diagnostics. The main process will supervise the integration process. It must never automatically retry a write whose outcome is unknown; it will first reconnect and read the current state.

Raw native pointers, Koffi objects and platform-specific structures stay within `src/steam`. The renderer receives only shared domain values through a minimal preload API.
