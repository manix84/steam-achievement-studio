import { expect, it } from 'vitest';
import { sortAchievements } from '../../src/renderer/src/achievementSort.js';

it('preserves Steam order within states and mixes them when sorting by name', () => {
  const entries = [
    { name: 'Alpha', unlocked: true },
    { name: 'Zulu', unlocked: false },
    { name: 'Unknown', unlocked: null },
    { name: 'Bravo', unlocked: false },
    { name: 'Charlie', unlocked: true },
  ];
  expect(
    sortAchievements(entries, 'locked-first', (entry) => entry.unlocked).map(({ name }) => name),
  ).toEqual(['Zulu', 'Bravo', 'Alpha', 'Charlie', 'Unknown']);
  expect(
    sortAchievements(entries, 'alphabetical', (entry) => entry.unlocked).map(({ name }) => name),
  ).toEqual(['Alpha', 'Bravo', 'Charlie', 'Unknown', 'Zulu']);
});
