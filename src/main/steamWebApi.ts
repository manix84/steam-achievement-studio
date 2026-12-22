import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { z } from 'zod';
import type { CachedGameDetails } from '../shared/studioApi.js';
import type { LiveAchievementReport } from '../shared/schemas/steamProtocol.js';

export class SteamWebApiError extends Error {
  constructor(readonly status: number) {
    super(`Steam Web API returned HTTP ${String(status)}.`);
  }
}

const request = async (
  path: string,
  params: Record<string, string>,
  key: string,
  signal: AbortSignal,
) => {
  const url = new URL(path, 'https://api.steampowered.com');
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    headers: { 'x-webapi-key': key },
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new SteamWebApiError(response.status);
  return response.json() as Promise<unknown>;
};

const ownedGamesSchema = z.object({
  response: z.object({
    game_count: z.number().int().nonnegative(),
    games: z
      .array(
        z.object({
          appid: z.number().int().positive().max(0xffffffff),
          name: z.string().optional(),
          rtime_last_played: z.number().int().positive().optional().catch(undefined),
        }),
      )
      .max(30_000)
      .optional(),
  }),
});

export const getOwnedGames = async (steamId: string, key: string, signal: AbortSignal) => {
  const result = ownedGamesSchema.safeParse(
    await request(
      '/IPlayerService/GetOwnedGames/v1/',
      {
        steamid: steamId,
        include_appinfo: '1',
        include_played_free_games: '1',
      },
      key,
      signal,
    ),
  );
  if (!result.success) return null;
  const { games, game_count } = result.data.response;
  if (!games && game_count !== 0) return null;
  return (games ?? []).map(({ appid, name, rtime_last_played }) => ({
    appId: String(appid),
    name: name ?? null,
    lastPlayed: rtime_last_played ?? null,
  }));
};

const achievementsSchema = z.object({
  playerstats: z.object({
    steamID: z.string(),
    success: z.literal(true),
    achievements: z
      .array(
        z.object({
          apiname: z.string().min(1),
          achieved: z.union([z.literal(0), z.literal(1)]),
          unlocktime: z.number().int().nonnegative().optional(),
        }),
      )
      .max(10_000),
  }),
});

export const getWebAchievements = async (
  appId: number,
  steamId: string,
  accountBinding: string,
  key: string,
  signal: AbortSignal,
): Promise<LiveAchievementReport | null> => {
  const parsed = achievementsSchema.safeParse(
    await request(
      '/ISteamUserStats/GetPlayerAchievements/v1/',
      {
        steamid: steamId,
        appid: String(appId),
      },
      key,
      signal,
    ),
  );
  if (!parsed.success || parsed.data.playerstats.steamID !== steamId) return null;
  const { achievements } = parsed.data.playerstats;
  if (new Set(achievements.map(({ apiname }) => apiname)).size !== achievements.length) return null;
  return {
    appId,
    accountBinding,
    achievements: achievements.map(({ apiname, achieved, unlocktime }) => ({
      id: apiname,
      unlocked: achieved === 1,
      unlockTime: unlocktime || null,
    })),
    stats: [],
  };
};

const gameSchema = z.object({
  game: z.object({
    availableGameStats: z
      .object({
        achievements: z
          .array(
            z.object({
              name: z.string().min(1),
              displayName: z.string().optional(),
              description: z.string().optional(),
              hidden: z.union([z.literal(0), z.literal(1)]).optional(),
              icon: z.string().optional(),
              icongray: z.string().optional(),
            }),
          )
          .max(10_000)
          .optional(),
        stats: z
          .array(z.object({ name: z.string().min(1), displayName: z.string().optional() }))
          .max(10_000)
          .optional(),
      })
      .optional(),
  }),
});

const parseWebGameSchema = (data: unknown): CachedGameDetails['schema'] => {
  const parsed = gameSchema.safeParse(data);
  if (!parsed.success) return null;
  const definitions = parsed.data.game.availableGameStats;
  const iconFile = (url: string | undefined) => url?.match(/\/([a-f0-9]{40}\.jpg)$/i)?.[1] ?? null;
  return {
    groups: [],
    achievements: (definitions?.achievements ?? []).map((item) => ({
      id: item.name,
      name: item.displayName || item.name,
      description: item.description ?? '',
      hidden: item.hidden === 1,
      icon: iconFile(item.icon),
      lockedIcon: iconFile(item.icongray),
      permission: null,
      progress: null,
      groupId: null,
    })),
    stats: (definitions?.stats ?? []).map((item) => ({
      id: item.name,
      index: '',
      name: item.displayName || item.name,
      kind: 'unsupported',
      min: null,
      max: null,
      maxChange: null,
      incrementOnly: false,
      permission: null,
    })),
  };
};

export const readWebGameSchema = async (root: string, appId: string) => {
  try {
    const raw = await readFile(join(root, 'schemas', appId + '.json'), 'utf8');
    return parseWebGameSchema(JSON.parse(raw));
  } catch {
    return null;
  }
};

export const getWebGameSchema = async (
  root: string,
  appId: string,
  key: string,
  signal: AbortSignal,
) => {
  const data = await request(
    '/ISteamUserStats/GetSchemaForGame/v2/',
    { appid: appId, l: 'english' },
    key,
    signal,
  );
  const schema = parseWebGameSchema(data);
  if (!schema) return null;
  signal.throwIfAborted();
  const directory = join(root, 'schemas');
  const temporary = join(directory, randomUUID() + '.tmp');
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(temporary, JSON.stringify(data), { mode: 0o600 });
    await rename(temporary, join(directory, appId + '.json'));
  } catch {
    // A fetched schema can still be used when the cache is unwritable.
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
  return schema;
};

const userStatsSchema = z.object({
  playerstats: z.object({
    steamID: z.string(),
    stats: z
      .array(z.object({ name: z.string(), value: z.number() }))
      .max(10_000)
      .optional(),
  }),
});
export const getWebUserStats = async (
  appId: string,
  steamId: string,
  key: string,
  signal: AbortSignal,
) => {
  const parsed = userStatsSchema.safeParse(
    await request(
      '/ISteamUserStats/GetUserStatsForGame/v2/',
      {
        appid: appId,
        steamid: steamId,
      },
      key,
      signal,
    ),
  );
  if (!parsed.success || parsed.data.playerstats.steamID !== steamId) return [];
  return (parsed.data.playerstats.stats ?? []).map(({ name, value }) => ({ id: name, value }));
};
