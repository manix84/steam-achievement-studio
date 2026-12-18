import type { LiveAchievementReport } from './schemas/steamProtocol.js';

export const achievementTotals = (snapshot: LiveAchievementReport, observedAt: number) =>
  snapshot.achievements.some(({ unlocked }) => unlocked === null)
    ? undefined
    : {
        unlocked: snapshot.achievements.filter(({ unlocked }) => unlocked).length,
        total: snapshot.achievements.length,
        observedAt,
      };

export const isAchievementComplete = (totals: { unlocked: number; total: number } | undefined) =>
  totals !== undefined && totals.total > 0 && totals.unlocked === totals.total;
