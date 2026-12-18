import { getWebAchievements } from './steamWebApi.js';
import { achievementTotals } from '../shared/achievementTotals.js';
import { z } from 'zod';
import { getRecentSteamAccount } from '../steam/services/cachedAchievementCounts.js';

const pageSchema = z.object({ renderContext: z.object({ queryData: z.string() }) });
const querySchema = z.object({
  queries: z.array(
    z.object({ queryKey: z.array(z.unknown()), state: z.object({ data: z.unknown() }) }),
  ),
});
const definitionsSchema = z.object({
  appid: z.number(),
  schema_hash: z.union([z.number(), z.string()]),
  groups: z.array(
    z.object({
      ispublic: z.boolean(),
      archived: z.boolean(),
      developeronly: z.boolean(),
      achievements: z.array(z.object({ internal_key: z.number().int(), archived: z.boolean() })),
    }),
  ),
});
const playerSchema = z.object({
  appid: z.number(),
  steamid: z.string(),
  schema_hash: z.union([z.number(), z.string()]),
  achievements: z.record(z.string(), z.object({ unlocked: z.boolean() })),
});

export const parseCommunityAchievementCounts = (html: string, appId: number, steamId: string) => {
  const script = /<script\b[^>]*\bid="valve-ssr-data"[^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1];
  if (!script) return null;
  try {
    const page = pageSchema.parse(JSON.parse(script));
    const { queries } = querySchema.parse(JSON.parse(page.renderContext.queryData));
    const find = (kind: string, account?: string) =>
      queries.find(
        ({ queryKey }) =>
          queryKey[0] === 'achievements' &&
          queryKey[1] === appId &&
          queryKey[2] === kind &&
          queryKey[3] === account,
      )?.state.data;
    const definitions = definitionsSchema.parse(find('schema_v2'));
    const player = playerSchema.parse(find('user_achievements', steamId));
    if (
      definitions.appid !== appId ||
      player.appid !== appId ||
      player.steamid !== steamId ||
      definitions.schema_hash !== player.schema_hash
    )
      return null;
    const keys = new Set(
      definitions.groups
        .filter(({ ispublic, archived, developeronly }) => ispublic && !archived && !developeronly)
        .flatMap(({ achievements }) =>
          achievements
            .filter(({ archived }) => !archived)
            .map(({ internal_key }) => String(internal_key)),
        ),
    );
    return {
      total: keys.size,
      unlocked: [...keys].filter((key) => player.achievements[key]?.unlocked).length,
    };
  } catch {
    return null;
  }
};

export const getCommunityAchievementCount = async (
  appId: number,
  signal: AbortSignal,
  key: string | null = null,
) => {
  const account = await getRecentSteamAccount();
  if (!account || signal.aborted) return null;
  if (key) {
    const snapshot = await getWebAchievements(
      appId,
      account.steamId,
      account.binding,
      key,
      signal,
    ).catch(() => null);
    signal.throwIfAborted();
    const totals = snapshot && achievementTotals(snapshot, Date.now());
    if (totals) return { account: account.binding, totals };
  }
  const url = new URL(
    `/profiles/${account.steamId}/achievements/${String(appId)}`,
    'https://steamcommunity.com',
  );
  const response = await fetch(url, {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (
    !response.ok ||
    !response.headers.get('content-type')?.includes('text/html') ||
    !response.body
  )
    return null;
  const decoder = new TextDecoder();
  let html = '';
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 8 * 1024 * 1024) return null;
    html += decoder.decode(chunk, { stream: true });
  }
  const totals = parseCommunityAchievementCounts(html + decoder.decode(), appId, account.steamId);
  signal.throwIfAborted();
  return totals
    ? { account: account.binding, totals: { ...totals, observedAt: Date.now() } }
    : null;
};
