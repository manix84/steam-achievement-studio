import { join } from 'node:path';

import type { PlatformSteamPaths } from './types.js';

export const getLinuxSteamPaths = (environment: NodeJS.ProcessEnv): PlatformSteamPaths => {
  const home = environment.HOME;
  const installations = home
    ? [
        join(home, '.steam', 'steam'),
        join(home, '.local', 'share', 'Steam'),
        join(home, '.var', 'app', 'com.valvesoftware.Steam', 'data', 'Steam'),
        join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam'),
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
