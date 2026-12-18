import { posix } from 'node:path';

import type { PlatformSteamPaths } from './types.js';

export const getLinuxSteamPaths = (environment: NodeJS.ProcessEnv): PlatformSteamPaths => {
  const home = environment.HOME;
  const installations = home
    ? [
        posix.join(home, '.steam', 'steam'),
        posix.join(home, '.local', 'share', 'Steam'),
        posix.join(home, '.var', 'app', 'com.valvesoftware.Steam', 'data', 'Steam'),
        posix.join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam'),
      ]
    : [];

  return {
    platform: 'linux',
    installations,
    processNames: ['steam'],
    libraryRelativePaths: [
      'ubuntu12_64/steamclient.so',
      'linux64/steamclient.so',
      'steamapps/common/Steamworks SDK Redist/linux64/steamclient.so',
    ],
  };
};
