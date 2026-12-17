import { describe, expect, it } from 'vitest';

import { protocolVersion, steamDiagnosticSchema } from '../../src/shared/schemas/steamProtocol.js';

describe('Steam diagnostic protocol', () => {
  it('rejects capability reports with the wrong protocol version', () => {
    expect(() =>
      steamDiagnosticSchema.parse({
        protocolVersion: '99',
        platform: 'linux',
        architecture: 'x64',
        installationPath: null,
        running: false,
        processDetectionError: null,
        nativeLibraryPath: null,
        libraryProbe: 'not-requested',
        libraryProbeError: null,
        capabilities: {
          installationDetection: true,
          processDetection: true,
          libraryDiscovery: true,
          libraryLoading: false,
          steamConnection: false,
          activeAccount: false,
          gameLibrary: false,
          achievementRead: false,
          statisticRead: false,
          writes: false,
        },
        limitations: [],
      }),
    ).toThrow();
    expect(protocolVersion).toBe('0.1.0');
  });
});
