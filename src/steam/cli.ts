import { runSteamDiagnostics } from './diagnostics.js';

void runSteamDiagnostics(process.argv.includes('--probe-library'))
  .then((diagnostic) => {
    process.stdout.write(`${JSON.stringify(diagnostic, null, 2)}\n`);
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown diagnostics error';
    process.stderr.write(`Steam diagnostics failed: ${message}\n`);
    process.exitCode = 1;
  });
