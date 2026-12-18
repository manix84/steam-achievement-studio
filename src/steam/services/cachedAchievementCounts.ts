import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CachedAchievementCounts } from '../../shared/studioApi.js';
import { getPlatformSteamPaths } from '../platforms/index.js';
import { countCachedAchievements, getCachedGameSchema, getCachedStatValues } from './gameSchema.js';
import { readSteamFile } from './installedGames.js';

export const getRecentSteamAccount = async () => {
  for (const root of getPlatformSteamPaths(process.platform).installations) {
    try {
      const users = (await readSteamFile(join(root, 'config', 'loginusers.vdf'))).get('users');
      if (!(users instanceof Map)) continue;
      const accounts = [...users].flatMap(([id, fields]) => {
        if (!/^\d{17}$/.test(id) || !(fields instanceof Map)) return [];
        return [
          {
            id,
            time: Number(fields.get('timestamp')) || 0,
            recent: fields.get('mostrecent') === '1',
          },
        ];
      });
      const [account] = accounts.sort(
        (a, b) => Number(b.recent) - Number(a.recent) || b.time - a.time,
      );
      if (!account) continue;
      return {
        root,
        steamId: account.id,
        binding: createHash('sha256').update(account.id).digest('hex'),
      };
    } catch {
      // This installation may not have a readable login cache yet.
    }
  }
  return null;
};

export const getCachedAchievementCounts = async (): Promise<CachedAchievementCounts | null> => {
  const account = await getRecentSteamAccount();
  if (!account) return null;
  const { root, steamId, binding } = account;
  const accountId = BigInt(steamId);
  const byApp: CachedAchievementCounts['byApp'] = {};
  const directory = join(root, 'appcache', 'stats');
  const names = await readdir(directory).catch(() => []);
  const pattern = new RegExp(
    `^UserGameStats_${String(accountId & 0xffffffffn)}_([1-9]\\d{0,9})\\.bin$`,
  );
  for (const name of names) {
    const appId = pattern.exec(name)?.[1];
    if (!appId) continue;
    const [schema, values, file] = await Promise.all([
      getCachedGameSchema(appId, [root]),
      getCachedStatValues(Number(appId), accountId, [root]),
      stat(join(directory, name)).catch(() => null),
    ]);
    if (!schema || !values || !file) continue;
    const totals = countCachedAchievements(values, schema.achievementBits);
    if (totals) byApp[appId] = { ...totals, observedAt: file.mtimeMs };
  }
  return { account: binding, byApp };
};
