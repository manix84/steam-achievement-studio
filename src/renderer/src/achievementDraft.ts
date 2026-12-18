import type { AchievementWrite } from '../../shared/schemas/steamProtocol.js';

export const toggleAchievementDraft = (
  draft: AchievementWrite | undefined,
  game: Pick<AchievementWrite, 'appId' | 'accountBinding'>,
  id: string,
  original: boolean,
): AchievementWrite | undefined => {
  if (draft && (draft.appId !== game.appId || draft.accountBinding !== game.accountBinding)) {
    return draft;
  }
  const changes = draft?.changes ?? [];
  const next = changes.some((change) => change.id === id)
    ? changes.filter((change) => change.id !== id)
    : changes.length < 100
      ? [...changes, { id, original, desired: !original }]
      : changes;
  return next.length || draft?.statChanges?.length
    ? { ...game, changes: next, ...(draft?.statChanges && { statChanges: draft.statChanges }) }
    : undefined;
};
