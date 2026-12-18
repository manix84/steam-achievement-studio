import type { CachedStat } from './studioApi.js';

export const statBounds = (stat: CachedStat, current: number | null) => {
  const delta = stat.maxChange && stat.maxChange > 0 ? stat.maxChange : null;
  const schemaMin = stat.min ?? 0;
  const lower =
    current === null
      ? schemaMin
      : Math.max(
          schemaMin,
          stat.incrementOnly ? current : delta === null ? schemaMin : current - delta,
        );
  const ceiling = stat.max ?? stat.progressTarget ?? null;
  const upper =
    ceiling === null || current === null || delta === null
      ? ceiling
      : Math.min(ceiling, current + delta);
  const min = stat.kind === 'integer' ? Math.max(-2147483648, Math.ceil(lower)) : lower;
  const max =
    upper !== null && stat.kind === 'integer' ? Math.min(2147483647, Math.floor(upper)) : upper;
  return { min, max };
};

export const canSetStat = (stat: CachedStat, current: number, desired: number) => {
  const { min, max } = statBounds(stat, current);
  return (
    stat.permission === 0 &&
    stat.kind !== 'unsupported' &&
    max !== null &&
    desired >= min &&
    desired <= max &&
    (stat.kind === 'integer' ? Number.isInteger(desired) : Number.isFinite(Math.fround(desired)))
  );
};
