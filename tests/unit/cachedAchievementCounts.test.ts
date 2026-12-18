import { expect, it } from 'vitest';
import { countCachedAchievements } from '../../src/steam/services/gameSchema.js';

it('counts only defined achievement bits and rejects incomplete cache groups', () => {
  const cache = new Map([
    ['1', new Map([['data', -2147483647]])],
    ['2', new Map([['data', 2]])],
  ]);
  expect(
    countCachedAchievements(cache, [
      { group: '1', bit: 0 },
      { group: '1', bit: 31 },
      { group: '2', bit: 0 },
    ]),
  ).toEqual({ unlocked: 2, total: 3 });
  expect(countCachedAchievements(cache, [{ group: '3', bit: 0 }])).toBeNull();
});
