import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  getCachedAchievementCounts,
  getRecentSteamAccount,
} from '../steam/services/cachedAchievementCounts.js';
import { achievementTotals } from '../shared/achievementTotals.js';
import type { SteamWebSyncProgress, StudioApi } from '../shared/studioApi.js';
import { mergeSnapshotCounts, saveGameSnapshot } from './gameSnapshotCache.js';
import { getOwnedGames, getWebAchievements, SteamWebApiError } from './steamWebApi.js';

const ownedIndex = z
  .array(
    z.object({
      appId: z.string().regex(/^[1-9]\d{0,9}$/),
      name: z.string().nullable(),
      lastPlayed: z.number().nullable(),
    }),
  )
  .max(30_000);

export const readOwnedIndex = async (root: string, account: string) => {
  try {
    return ownedIndex.parse(JSON.parse(await readFile(join(root, account, 'owned.json'), 'utf8')));
  } catch {
    return undefined;
  }
};

export const syncSteamWebLibrary = async (
  root: string,
  localRoot: string,
  appIds: string[],
  key: string,
  signal: AbortSignal,
  emit: (progress: SteamWebSyncProgress) => void,
): ReturnType<StudioApi['syncSteamWeb']> => {
  const account = await getRecentSteamAccount();
  if (!account || signal.aborted) return 'unavailable';
  const { binding, steamId } = account;
  try {
    const owned = await getOwnedGames(steamId, key, signal);
    signal.throwIfAborted();
    if (owned) {
      const directory = join(root, binding);
      const temporary = join(directory, randomUUID() + '.tmp');
      try {
        await mkdir(directory, { recursive: true, mode: 0o700 });
        await writeFile(temporary, JSON.stringify(owned), { mode: 0o600 });
        await rename(temporary, join(directory, 'owned.json'));
      } catch {
        // Keep the fetched games available for this session.
      } finally {
        await rm(temporary, { force: true }).catch(() => undefined);
      }
    }
    const local = await getCachedAchievementCounts();
    if (local?.account !== binding) return 'unavailable';
    const known = await mergeSnapshotCounts(root, await mergeSnapshotCounts(localRoot, local));
    const missing = [...new Set([...appIds, ...(owned ?? []).map(({ appId }) => appId)])].filter(
      (id) => !known.byApp[id],
    );
    let checked = 0;
    emit({ account: binding, ...(owned && { ownedGames: owned }), checked, total: missing.length });
    for (const id of missing) {
      await delay(300, undefined, { signal });
      const fetchSnapshot = () => getWebAchievements(Number(id), steamId, binding, key, signal);
      let snapshot;
      try {
        snapshot = await fetchSnapshot().catch(async (error: unknown) => {
          if (error instanceof SteamWebApiError && error.status === 429) {
            await delay(15_000, undefined, { signal });
          } else if (error instanceof SteamWebApiError && error.status >= 500) {
            await delay(1000, undefined, { signal });
          } else {
            throw error;
          }
          return fetchSnapshot();
        });
      } catch (error) {
        if (error instanceof SteamWebApiError) {
          const ignored = owned ? [400, 403, 404] : [400, 404];
          if (!ignored.includes(error.status) && error.status < 500) throw error;
        } else if (
          !(error instanceof TypeError) &&
          !(error instanceof Error && error.name === 'TimeoutError')
        ) {
          throw error;
        }
      }
      checked++;
      const totals = snapshot && achievementTotals(snapshot, Date.now());
      signal.throwIfAborted();
      if (snapshot && totals) {
        await saveGameSnapshot(root, snapshot);
        emit({ account: binding, count: { appId: id, totals }, checked, total: missing.length });
      } else if (checked % 10 === 0 || checked === missing.length) {
        emit({ account: binding, checked, total: missing.length });
      }
    }
    return 'done';
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return 'unavailable';
    if (error instanceof SteamWebApiError) {
      if ([401, 403].includes(error.status)) return 'restricted';
      if (error.status === 429) return 'rate-limited';
    }
    return 'failed';
  }
};
