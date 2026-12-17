import type { PlatformSteamPaths } from './types.js';

export const getWindowsSteamPaths = (environment: NodeJS.ProcessEnv): PlatformSteamPaths => {
  const installations = [environment['ProgramFiles(x86)'], environment.ProgramFiles]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .map((value) => `${value}\\Steam`);

  return {
    platform: 'windows',
    installations,
    processNames: ['steam.exe'],
    libraryRelativePaths: ['steamclient64.dll'],
  };
};
