import { access, readdir, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import type { PlatformSteamPaths } from '../platforms/types.js';

const execFileAsync = promisify(execFile);

const firstAccessiblePath = async (paths: readonly string[]): Promise<string | null> => {
  for (const path of paths) {
    try {
      await access(path, constants.R_OK);
      return path;
    } catch {
      // An absent or inaccessible candidate is expected during platform discovery.
    }
  }
  return null;
};

export const findSteamInstallation = async (paths: PlatformSteamPaths): Promise<string | null> =>
  firstAccessiblePath(paths.installations);

export const findSteamLibrary = async (
  paths: PlatformSteamPaths,
  installationPath: string | null,
): Promise<string | null> => {
  if (installationPath === null) return null;
  return firstAccessiblePath(
    paths.libraryRelativePaths.map((relativePath) => join(installationPath, relativePath)),
  );
};

const isLinuxProcessRunning = async (processNames: readonly string[]): Promise<boolean> => {
  const entries = await readdir('/proc', { withFileTypes: true });
  const processDirectories = entries.filter(
    (entry) => entry.isDirectory() && /^\d+$/.test(entry.name),
  );
  for (const directory of processDirectories) {
    try {
      const name = (await readFile(join('/proc', directory.name, 'comm'), 'utf8')).trim();
      if (processNames.includes(name)) return true;
    } catch {
      // Processes can exit while /proc is being inspected.
    }
  }
  return false;
};

export interface ProcessDetectionResult {
  running: boolean;
  error: string | null;
}

export const detectSteamProcess = async (
  paths: PlatformSteamPaths,
): Promise<ProcessDetectionResult> => {
  try {
    if (paths.platform === 'linux') {
      return { running: await isLinuxProcessRunning(paths.processNames), error: null };
    }
    const command = paths.platform === 'windows' ? 'tasklist.exe' : 'ps';
    const arguments_ =
      paths.platform === 'windows' ? ['/FO', 'CSV', '/NH'] : ['-ax', '-o', 'comm='];
    const { stdout } = await execFileAsync(command, arguments_, { encoding: 'utf8' });
    const normalisedOutput = stdout.toLowerCase();
    return {
      running: paths.processNames.some((name) => normalisedOutput.includes(name.toLowerCase())),
      error: null,
    };
  } catch (error: unknown) {
    return {
      running: false,
      error: error instanceof Error ? error.message : 'Unknown process detection error',
    };
  }
};
