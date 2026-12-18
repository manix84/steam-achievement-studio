import { z } from 'zod';

const responseSchema = z.object({
  achievementpercentages: z.object({
    achievements: z
      .array(
        z.object({
          name: z.string(),
          percent: z
            .union([z.number(), z.string().regex(/^\d+(\.\d+)?$/)])
            .transform(Number)
            .pipe(z.number().min(0).max(100)),
        }),
      )
      .max(10_000),
  }),
});

const cache = new Map<string, { id: string; percent: number }[]>();

export const getAchievementRarity = async (appId: string, signal: AbortSignal | null) => {
  const saved = cache.get(appId);
  if (saved) return saved;
  if (!signal || signal.aborted) return [];
  const url = new URL(
    'https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/',
  );
  url.searchParams.set('gameid', appId);
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
    redirect: 'error',
  });
  if (!response.ok) return [];
  const data = responseSchema.parse(await response.json());
  const rarity = data.achievementpercentages.achievements.map(({ name, percent }) => ({
    id: name,
    percent,
  }));
  cache.set(appId, rarity);
  return rarity;
};
