import { runSteamDiagnostics } from './diagnostics.js';
import { discoverInstalledGames } from './services/installedGames.js';
import { readSelectedApp } from './services/readSelectedApp.js';
import { achievementWriteSchema } from '../shared/schemas/steamProtocol.js';

const run = async () => {
  const writeIndex = process.argv.indexOf('--write-achievement');
  if (writeIndex >= 0) {
    const change = achievementWriteSchema.parse(JSON.parse(process.argv[writeIndex + 1] ?? 'null'));
    const backupDirectory = process.argv[writeIndex + 2];
    if (!backupDirectory) throw new Error('The write pilot requires a backup directory');
    return readSelectedApp(change.appId, { change, backupDirectory });
  }
  if (process.argv.includes('--read-achievements')) return readSelectedApp(process.argv.at(-1));
  const report = await runSteamDiagnostics(false);
  return { ...report, installedLibrary: await discoverInstalledGames(report.installationPath) };
};

void run()
  .then((report) => {
    process.parentPort.postMessage({ report });
  })
  .catch((error: unknown) => {
    process.parentPort.postMessage({
      error: error instanceof Error ? error.message : 'Steam operation failed',
    });
  });
