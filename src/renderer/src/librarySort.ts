export type LibrarySort = 'alphabetical' | 'recent';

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
    byName.compare(left.name ?? '', right.name ?? '') || Number(left.appId) - Number(right.appId)
  );
};
