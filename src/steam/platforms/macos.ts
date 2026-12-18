import { posix } from 'node:path';

import type { PlatformSteamPaths } from './types.js';

export const getMacosSteamPaths = (environment: NodeJS.ProcessEnv): PlatformSteamPaths => ({
  platform: 'macos',
  installations: environment.HOME
    ? [posix.join(environment.HOME, 'Library', 'Application Support', 'Steam')]
    : [],
  processNames: ['steam_osx'],
  libraryRelativePaths: ['Steam.AppBundle/Steam/Contents/MacOS/steamclient.dylib'],
});
