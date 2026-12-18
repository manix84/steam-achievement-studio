import { mdiTrophyOutline } from '@mdi/js';
import { isAchievementComplete } from '../../shared/achievementTotals.js';
import styles from './studio.module.scss';

export interface AchievementTotals {
  unlocked: number;
  total: number;
}

export const AchievementCount = ({ totals }: { totals: AchievementTotals | undefined }) => {
  const complete = isAchievementComplete(totals);
  return (
    <span
      className={styles.achievementCount}
      data-complete={complete}
      data-unknown={!totals}
      title={
        complete
          ? 'All achievements unlocked'
          : totals
            ? 'Achievements unlocked'
            : 'Achievement count unknown'
      }
    >
      <svg aria-hidden={true} viewBox={'0 0 24 24'} width={16} height={16}>
        <path fill={'currentColor'} d={mdiTrophyOutline} />
      </svg>
      <span className={styles.achievementCountLabel}>Achievements unlocked </span>
      <span>{totals ? `${String(totals.unlocked)} / ${String(totals.total)}` : '? / ?'}</span>
    </span>
  );
};
