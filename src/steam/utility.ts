import { runSteamDiagnostics } from './diagnostics.js';
import { discoverInstalledGames } from './services/installedGames.js';
import { readSelectedApp } from './services/readSelectedApp.js';

const run = process.argv.includes('--read-achievements')
  ? readSelectedApp(process.argv.at(-1))
  : runSteamDiagnostics(false).then(async (report) => ({
      ...report,
      installedLibrary: await discoverInstalledGames(report.installationPath),
    }));

void run
  .then((report) => {
    process.parentPort.postMessage({ report });
  })
  .catch((error: unknown) => {
    process.parentPort.postMessage({
      error: error instanceof Error ? error.message : 'Steam operation failed',
    });
  });
