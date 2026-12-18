import { expect, it } from 'vitest';
import { compareGames, groupByCompletion } from '../../src/renderer/src/librarySort.js';

it('sorts by name or timestamp and puts unknown values last', () => {
  const games = [
    { appId: '1', name: 'Alpha', lastPlayed: null },
    { appId: '2', name: 'Zulu', lastPlayed: 200 },
    { appId: '3', name: 'Bravo', lastPlayed: 200 },
    { appId: '4', name: null, lastPlayed: 100 },
  ];
  expect(
    games.toSorted((a, b) => compareGames(a, b, 'alphabetical')).map((game) => game.appId),
  ).toEqual(['1', '3', '2', '4']);
  expect(
    games.toSorted((a, b) => compareGames(a, b, 'alphabetical-desc')).map(({ appId }) => appId),
  ).toEqual(['2', '3', '1', '4']);
  expect(games.toSorted((a, b) => compareGames(a, b, 'recent')).map((game) => game.appId)).toEqual([
    '3',
    '2',
    '4',
    '1',
  ]);
});

it('reverses known incomplete ratios while keeping completed and unknown entries stable', () => {
  const games = ['Unseen', 'Zulu', 'Low', 'High', 'Alpha', 'No achievements'].map((name) => ({
    name,
    appId: name,
    lastPlayed: null,
  }));
  const totals = new Map([
    ['Zulu', { unlocked: 2, total: 2 }],
    ['Alpha', { unlocked: 10, total: 10 }],
    ['Low', { unlocked: 20, total: 100 }],
    ['High', { unlocked: 9, total: 10 }],
    ['No achievements', { unlocked: 0, total: 0 }],
  ]);
  const descending = groupByCompletion(games, (id) => totals.get(id), false);
  const ascending = groupByCompletion(games, (id) => totals.get(id), true);
  expect(descending.incomplete.map(({ name }) => name)).toEqual([
    'High',
    'Low',
    'No achievements',
    'Unseen',
  ]);
  expect(ascending.incomplete.map(({ name }) => name)).toEqual([
    'Low',
    'High',
    'No achievements',
    'Unseen',
  ]);
  expect(ascending.completed.map(({ name }) => name)).toEqual(['Alpha', 'Zulu']);
  expect(ascending.completed).toEqual(descending.completed);
});
