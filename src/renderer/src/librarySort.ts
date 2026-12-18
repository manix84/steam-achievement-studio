import { isAchievementComplete } from '../../shared/achievementTotals.js';
import type { AchievementTotals } from './AchievementCount.js';

export type LibrarySort =
  'alphabetical' | 'alphabetical-desc' | 'recent' | 'completion' | 'completion-asc';

export const isCompletionSort = (sort: LibrarySort) =>
  sort === 'completion' || sort === 'completion-asc';

export const readLibrarySort = (saved: string | null): LibrarySort =>
  saved === 'alphabetical-desc' ||
  saved === 'recent' ||
  saved === 'completion' ||
  saved === 'completion-asc'
    ? saved
    : 'alphabetical';

interface SortableGame {
  appId: string;
  name: string | null;
  lastPlayed: number | null;
}

const byName = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export const compareGames = (left: SortableGame, right: SortableGame, sort: LibrarySort) => {
  if (sort === 'recent' && left.lastPlayed !== right.lastPlayed) {
    return (right.lastPlayed ?? 0) - (left.lastPlayed ?? 0);
  }
  if (left.name === null || right.name === null) {
    if (left.name !== null) return -1;
    if (right.name !== null) return 1;
  }
  return (
    (sort === 'alphabetical-desc' ? -1 : 1) * byName.compare(left.name ?? '', right.name ?? '') ||
    Number(left.appId) - Number(right.appId)
  );
};

export const groupByCompletion = <T extends SortableGame>(
  games: T[],
  totalsFor: (appId: string) => AchievementTotals | undefined,
  ascending: boolean,
) => {
  const incomplete: T[] = [];
  const completed: T[] = [];
  for (const game of games) {
    (isAchievementComplete(totalsFor(game.appId)) ? completed : incomplete).push(game);
  }
  const ratio = (game: T) => {
    const totals = totalsFor(game.appId);
    return totals && totals.total > 0 ? totals.unlocked / totals.total : null;
  };
  incomplete.sort((left, right) => {
    const a = ratio(left);
    const b = ratio(right);
    if (a === null && b !== null) return 1;
    if (b === null && a !== null) return -1;
    return (
      (ascending ? 1 : -1) * ((a ?? 0) - (b ?? 0)) || compareGames(left, right, 'alphabetical')
    );
  });
  completed.sort((a, b) => compareGames(a, b, 'alphabetical'));
  return { incomplete, completed };
};
