import { getLinuxSteamPaths } from './linux.js';
import { getMacosSteamPaths } from './macos.js';
import type { PlatformSteamPaths } from './types.js';
import { getWindowsSteamPaths } from './windows.js';

export const getPlatformSteamPaths = (
  platform: NodeJS.Platform,
  environment: NodeJS.ProcessEnv = process.env,
): PlatformSteamPaths => {
  if (platform === 'win32') return getWindowsSteamPaths(environment);
  if (platform === 'linux') return getLinuxSteamPaths(environment);
  if (platform === 'darwin') return getMacosSteamPaths(environment);
  throw new Error(`Steam diagnostics do not support platform: ${platform}`);
};
