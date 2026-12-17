import { steamDiagnosticSchema, protocolVersion } from '../shared/schemas/steamProtocol.js';
import { probeNativeLibrary } from './bindings/libraryProbe.js';
import { getPlatformSteamPaths } from './platforms/index.js';
import {
  detectSteamProcess,
  findSteamInstallation,
  findSteamLibrary,
} from './services/detection.js';

export const runSteamDiagnostics = async (
  probeLibrary: boolean,
): Promise<ReturnType<typeof steamDiagnosticSchema.parse>> => {
  const platformPaths = getPlatformSteamPaths(process.platform);
  const installationPath = await findSteamInstallation(platformPaths);
  const [processDetection, nativeLibraryPath] = await Promise.all([
    detectSteamProcess(platformPaths),
    findSteamLibrary(platformPaths, installationPath),
  ]);
  const probe =
    probeLibrary && nativeLibraryPath !== null
      ? probeNativeLibrary(nativeLibraryPath)
      : { status: 'not-requested' as const, error: null };

  return steamDiagnosticSchema.parse({
    protocolVersion,
    platform: platformPaths.platform,
    architecture: process.arch,
    installationPath,
    running: processDetection.running,
    processDetectionError: processDetection.error,
    nativeLibraryPath,
    libraryProbe: probe.status,
    libraryProbeError: probe.error,
    capabilities: {
      installationDetection: true,
      processDetection: processDetection.error === null,
      libraryDiscovery: true,
      libraryLoading: probe.status === 'loaded',
      steamConnection: false,
      activeAccount: false,
      gameLibrary: false,
      achievementRead: false,
      statisticRead: false,
      writes: false,
    },
    limitations: [
      'No Steam client interface is bound yet.',
      'No account, game, achievement or statistic data is read.',
      'No write operations exist in this proof of concept.',
      'Library loading does not prove Steam interface compatibility.',
      ...(processDetection.error === null
        ? []
        : [`Steam process detection failed: ${processDetection.error}`]),
    ],
  });
};

const main = async (): Promise<void> => {
  const probeLibrary = process.argv.includes('--probe-library');
  const diagnostic = await runSteamDiagnostics(probeLibrary);
  process.stdout.write(`${JSON.stringify(diagnostic, null, 2)}\n`);
};

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === `file://${entryPath}`) {
  void main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown diagnostics error';
    process.stderr.write(`Steam diagnostics failed: ${message}\n`);
    process.exitCode = 1;
  });
}
