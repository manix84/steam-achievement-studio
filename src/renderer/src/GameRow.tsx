import { useEffect, useRef, useState } from 'react';
import { mdiImageOutline } from '@mdi/js';
import { AchievementCount, type AchievementTotals } from './AchievementCount.js';
import styles from './studio.module.scss';

export const GameRow = ({
  appId,
  name,
  online,
  achievementTotals,
  onSelect,
}: {
  appId: string;
  name: string | null;
  online: boolean;
  achievementTotals: AchievementTotals | undefined;
  onSelect: (artwork: string | null) => void;
}) => {
  const row = useRef<HTMLLIElement>(null);
  const [artwork, setArtwork] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [hero, setHero] = useState<string | null>(null);

  useEffect(() => {
    if (!row.current) return;
    let active = true;
    const load = async () => {
      const read = (kind: 'cover' | 'logo' | 'hero') =>
        window.studio.getArtwork(appId, kind).catch(() => null);
      const [clearLogo, banner] = await Promise.all([read('logo'), read('hero')]);
      const cover = clearLogo ? null : await read('cover');
      if (!active) return;
      setLogo(clearLogo);
      setHero(banner);
      setArtwork(cover);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: '100px' },
    );
    observer.observe(row.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [appId, online]);

  return (
    <li className={styles.gameRow} ref={row}>
      {hero && <img className={styles.gameBanner} src={hero} alt={''} />}
      <div className={logo ? styles.gameLogo : styles.gameCover} aria-hidden={true}>
        {logo ? (
          <img
            src={logo}
            alt={''}
            onError={() => {
              setLogo(null);
            }}
          />
        ) : artwork ? (
          <img src={artwork} alt={''} />
        ) : (
          <svg viewBox={'0 0 24 24'} width={22} height={22}>
            <path fill={'currentColor'} d={mdiImageOutline} />
          </svg>
        )}
      </div>
      <button
        type={'button'}
        className={styles.gameTitle}
        onClick={() => {
          onSelect(hero);
        }}
      >
        {name ?? 'Unknown Steam app'}
      </button>
      <div className={styles.gameMetadata}>
        <span>{appId}</span>
        <AchievementCount totals={achievementTotals} />
      </div>
    </li>
  );
};
