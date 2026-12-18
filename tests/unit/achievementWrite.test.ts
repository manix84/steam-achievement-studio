import { describe, expect, it } from 'vitest';
import { achievementWriteSchema } from '../../src/shared/schemas/steamProtocol.js';
import { canSetStat, statBounds } from '../../src/shared/statBounds.js';
import { toggleAchievementDraft } from '../../src/renderer/src/achievementDraft.js';

const unlock = { id: 'TEST_ACHIEVEMENT', original: false, desired: true };
const batch = {
  appId: '42',
  accountBinding: 'a'.repeat(64),
  changes: [unlock, { id: 'OTHER_ACHIEVEMENT', original: true, desired: false }],
};

describe('achievement commit contract', () => {
  it('keeps mixed toggles staged together and clears only the clicked achievement', () => {
    const game = { appId: batch.appId, accountBinding: batch.accountBinding };
    const first = toggleAchievementDraft(undefined, game, 'TEST_ACHIEVEMENT', false);
    const both = toggleAchievementDraft(first, game, 'OTHER_ACHIEVEMENT', true);
    expect(both).toEqual(batch);
    expect(toggleAchievementDraft(both, game, 'TEST_ACHIEVEMENT', false)?.changes).toEqual(
      batch.changes.slice(1),
    );
  });
  it('accepts mixed unlocks and resets but rejects duplicates and same-state changes', () => {
    expect(achievementWriteSchema.safeParse(batch).success).toBe(true);
    expect(achievementWriteSchema.safeParse({ ...batch, changes: [unlock, unlock] }).success).toBe(
      false,
    );
    expect(
      achievementWriteSchema.safeParse({ ...batch, changes: [{ ...unlock, desired: false }] })
        .success,
    ).toBe(false);
    expect(achievementWriteSchema.safeParse({ ...batch, changes: [] }).success).toBe(false);
  });
  it('rejects an unbound account or an invalid native identifier', () => {
    expect(achievementWriteSchema.safeParse({ ...batch, accountBinding: '' }).success).toBe(false);
    expect(
      achievementWriteSchema.safeParse({ ...batch, changes: [{ ...unlock, id: 'part\0other' }] })
        .success,
    ).toBe(false);
  });
});

it('accepts statistic-only and mixed commits, and keeps stats when the last lock toggle is cleared', () => {
  const stat = { id: 'COUNT', original: 1, desired: 3 };
  const mixed = { ...batch, changes: [unlock], statChanges: [stat] };
  const statsOnly = { ...mixed, changes: [] };
  expect(achievementWriteSchema.safeParse(mixed).success).toBe(true);
  expect(achievementWriteSchema.safeParse(statsOnly).success).toBe(true);
  expect(achievementWriteSchema.safeParse({ ...mixed, statChanges: [stat, stat] }).success).toBe(
    false,
  );
  expect(
    toggleAchievementDraft(
      mixed,
      { appId: mixed.appId, accountBinding: mixed.accountBinding },
      unlock.id,
      unlock.original,
    ),
  ).toEqual(statsOnly);
});

it('enforces schema bounds, change limits, integer steps, and permissions', () => {
  const stat = {
    id: 'COUNT',
    index: '1',
    name: 'Count',
    kind: 'integer' as const,
    min: 0,
    max: 10,
    maxChange: 4,
    incrementOnly: true,
    permission: 0,
  };
  expect(statBounds(stat, 3)).toEqual({ min: 3, max: 7 });
  expect(canSetStat(stat, 3, 7)).toBe(true);
  expect(canSetStat(stat, 3, 2)).toBe(false);
  expect(canSetStat(stat, 3, 8)).toBe(false);
  expect(canSetStat(stat, 3, 4.5)).toBe(false);
  expect(canSetStat({ ...stat, max: null }, 3, 4)).toBe(false);
  expect(statBounds({ ...stat, max: null, progressTarget: 6 }, 3)).toEqual({ min: 3, max: 6 });
  expect(canSetStat({ ...stat, max: null, progressTarget: 6 }, 3, 7)).toBe(false);
  expect(statBounds({ ...stat, max: 5, progressTarget: 8 }, 3)).toEqual({ min: 3, max: 5 });
  expect(canSetStat({ ...stat, permission: 1 }, 3, 4)).toBe(false);
});
