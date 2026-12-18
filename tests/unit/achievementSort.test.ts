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

it('puts the rarest achievements first and preserves Steam order for missing percentages', () => {
  const entries = [
    { name: 'Zeta' },
    { name: 'Common', percent: 90 },
    { name: 'Rare', percent: 0 },
    { name: 'Alpha' },
  ];
  expect(
    sortAchievements(
      entries,
      'rarity',
      () => null,
      ({ percent }) => percent,
    ).map(({ name }) => name),
  ).toEqual(['Rare', 'Common', 'Zeta', 'Alpha']);
});
