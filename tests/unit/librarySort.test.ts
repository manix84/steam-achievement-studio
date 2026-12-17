import { expect, it } from 'vitest';
import { compareGames } from '../../src/renderer/src/librarySort.js';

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
  expect(games.toSorted((a, b) => compareGames(a, b, 'recent')).map((game) => game.appId)).toEqual([
    '3',
    '2',
    '4',
    '1',
  ]);
});
