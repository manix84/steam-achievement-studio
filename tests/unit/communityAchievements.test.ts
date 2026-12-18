import { expect, it } from 'vitest';
import { parseCommunityAchievementCounts } from '../../src/main/communityAchievements.js';

it('counts public achievement definitions against the matching player payload', () => {
  const steamId = '76561197968575517';
  const queries = [
    {
      queryKey: ['achievements', 500, 'schema_v2'],
      state: {
        data: {
          appid: 500,
          schema_hash: 7,
          groups: [
            {
              ispublic: true,
              archived: false,
              developeronly: false,
              achievements: [
                { internal_key: 1, archived: false },
                { internal_key: 2, archived: false },
                { internal_key: 3, archived: true },
              ],
            },
          ],
        },
      },
    },
    {
      queryKey: ['achievements', 500, 'user_achievements', steamId],
      state: {
        data: {
          appid: 500,
          schema_hash: 7,
          steamid: steamId,
          achievements: { 1: { unlocked: true }, 3: { unlocked: true } },
        },
      },
    },
  ];
  const payload = JSON.stringify({ renderContext: { queryData: JSON.stringify({ queries }) } });
  const html = `<script type="application/json" id="valve-ssr-data">${payload}</script>`;
  expect(parseCommunityAchievementCounts(html, 500, steamId)).toEqual({ unlocked: 1, total: 2 });
  expect(parseCommunityAchievementCounts(html, 440, steamId)).toBeNull();
  expect(parseCommunityAchievementCounts(html, 500, '76561197968575518')).toBeNull();
  expect(parseCommunityAchievementCounts('Profile private', 500, steamId)).toBeNull();
});
