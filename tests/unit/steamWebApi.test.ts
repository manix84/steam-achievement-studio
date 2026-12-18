import { afterEach, expect, it, vi } from 'vitest';
import { getOwnedGames, getWebAchievements } from '../../src/main/steamWebApi.js';

afterEach(() => vi.unstubAllGlobals());

it('fetches owned games and achievement states from Valve with the key in a header', async () => {
  const steamId = '76561197968575517';
  const key = 'fixture-key';
  const binding = 'a'.repeat(64);
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        response: {
          game_count: 1,
          games: [{ appid: 500, name: 'Example game', rtime_last_played: 0 }],
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        playerstats: {
          steamID: steamId,
          success: true,
          achievements: [
            { apiname: 'FIRST', achieved: 1, unlocktime: 10 },
            { apiname: 'SECOND', achieved: 0, unlocktime: 0 },
          ],
        },
      }),
    );
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  expect(await getOwnedGames(steamId, key, signal)).toEqual([
    { appId: '500', name: 'Example game', lastPlayed: null },
  ]);
  expect(await getWebAchievements(500, steamId, binding, key, signal)).toMatchObject({
    appId: 500,
    accountBinding: binding,
    achievements: [
      { id: 'FIRST', unlocked: true, unlockTime: 10 },
      { id: 'SECOND', unlocked: false, unlockTime: null },
    ],
  });
  for (const [url, options] of fetcher.mock.calls as [URL, RequestInit][]) {
    expect(url.origin).toBe('https://api.steampowered.com');
    expect(url.searchParams.has('key')).toBe(false);
    expect(options.headers).toEqual({ 'x-webapi-key': key });
    expect(options.redirect).toBe('error');
  }
});
