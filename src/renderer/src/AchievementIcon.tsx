import { useEffect, useRef, useState } from 'react';
import { mdiTrophyOutline } from '@mdi/js';
import styles from './gameDetails.module.scss';

export const AchievementIcon = ({
  appId,
  filename,
  online,
}: {
  appId: string;
  filename: string | null;
  online: boolean;
}) => {
  const root = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<string | null>(null);
  useEffect(() => {
    if (!filename || !root.current) return;
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void window.studio
        .getAchievementIcon(appId, filename)
        .then((icon) => {
          if (active) setSource(icon);
        })
        .catch(() => {
          if (active) setSource(null);
        });
    });
    observer.observe(root.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [appId, filename, online]);
  return (
    <div className={styles.lockedIcon} ref={root} aria-hidden={true}>
      {source ? (
        <img
          className={styles.achievementImage}
          src={source}
          alt={''}
          onError={() => {
            setSource(null);
          }}
        />
      ) : (
        <svg viewBox={'0 0 24 24'} width={26} height={26}>
          <path fill={'currentColor'} d={mdiTrophyOutline} />
        </svg>
      )}
    </div>
  );
};
