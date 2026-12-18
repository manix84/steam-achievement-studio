export type AchievementSort = 'locked-first' | 'alphabetical' | 'rarity';

const names = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

const rank = (unlocked: boolean | null) => (unlocked === false ? 0 : unlocked === true ? 1 : 2);

export const sortAchievements = <T extends { name: string }>(
  entries: readonly T[],
  sort: AchievementSort,
  state: (entry: T) => boolean | null,
  rarity: (entry: T) => number | undefined = () => undefined,
): T[] =>
  entries.toSorted(
    sort === 'alphabetical'
      ? (left, right) => names.compare(left.name, right.name)
      : sort === 'rarity'
        ? (left, right) => (rarity(left) ?? Infinity) - (rarity(right) ?? Infinity)
        : (left, right) => rank(state(left)) - rank(state(right)),
  );
