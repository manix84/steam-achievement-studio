import { runSteamDiagnostics } from '../diagnostics.js';
import { getCachedGameSchema } from './gameSchema.js';
import type { AchievementWrite } from '../../shared/schemas/steamProtocol.js';

export const readSelectedApp = async (
  appId: string | undefined,
  pilot?: {
    change: AchievementWrite;
    backupDirectory: string;
  },
) => {
  if (!appId || !/^[1-9]\d{0,9}$/.test(appId) || Number(appId) > 0xffffffff) {
    throw new Error('Supply an explicit Steam App ID');
  }
  const diagnostic = await runSteamDiagnostics(false);
  if (!diagnostic.running || !diagnostic.nativeLibraryPath) {
    throw new Error(
      diagnostic.processDetectionError ?? 'Steam must be running with its native library available',
    );
  }
  const schema = await getCachedGameSchema(appId);
  if (!schema || (!schema.achievements.length && !schema.stats.length))
    throw new Error('Choose a game with cached achievement or stat definitions');
  if (
    pilot &&
    (pilot.change.appId !== appId ||
      pilot.change.changes.some(
        (change) => schema.achievements.find(({ id }) => id === change.id)?.permission !== 0,
      ))
  ) {
    throw new Error('An achievement is protected, unknown, or belongs to a different game');
  }
  const { readLiveAchievements } = await import('../bindings/liveRead.js');
  return readLiveAchievements(
    diagnostic.nativeLibraryPath,
    Number(appId),
    schema.achievements.map(({ id }) => id),
    schema.stats,
    pilot,
  );
};
