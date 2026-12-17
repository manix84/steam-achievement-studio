import { useEffect, useState, type ReactNode } from 'react';
import type { CachedGameDetails } from '../../shared/studioApi.js';
import type { LiveAchievementReport } from '../../shared/schemas/steamProtocol.js';
import { AchievementIcon } from './AchievementIcon.js';
import {
  mdiArrowLeft,
  mdiLockOutline,
  mdiLockOpenOutline,
  mdiTrophyOutline,
  mdiCheckCircleOutline,
  mdiSortAlphabeticalAscending,
} from '@mdi/js';
import { sortAchievements, type AchievementSort } from './achievementSort.js';
import studioStyles from './studio.module.scss';
import styles from './gameDetails.module.scss';

export interface SampleData {
  achievements: { name: string; description: string; unlocked: boolean }[];
  stats: { name: string; id: string; value: number }[];
}

interface GameDetailsProps {
  online?: boolean;
  supportsLiveRead?: boolean;
  game: { name: string; appId?: string; artwork?: string | null; status?: string };
  sample?: SampleData;
  onApply?: (sample: SampleData) => void;
  onBack?: () => void;
}

const Icon = ({ path }: { path: string }) => (
  <svg aria-hidden={true} viewBox={'0 0 24 24'} width={26} height={26}>
    <path fill={'currentColor'} d={path} />
  </svg>
);

const AchievementList = <T extends { name: string }>({
  entries,
  sort,
  state,
  render,
  empty,
}: {
  entries: readonly T[];
  sort: AchievementSort;
  state: (entry: T) => boolean | null;
  render: (entry: T) => ReactNode;
  empty: string;
}) => {
  if (entries.length === 0) return <p className={styles.cacheNotice}>{empty}</p>;
  if (sort === 'alphabetical') {
    return (
      <ul className={styles.rows} aria-label={'Achievements'}>
        {sortAchievements(entries, sort, state).map(render)}
      </ul>
    );
  }
  const groups = [
    { label: 'Locked', icon: mdiLockOutline, value: false },
    { label: 'Unlocked', icon: mdiLockOpenOutline, value: true },
    { label: 'State unavailable', icon: mdiTrophyOutline, value: null },
  ];
  return groups.map(({ label, icon, value }) => {
    const matches = entries.filter((entry) => state(entry) === value);
    if (matches.length === 0) return null;
    return (
      <section key={label} className={styles.achievementGroup} aria-label={label}>
        <h2>
          <Icon path={icon} />
          {label}
        </h2>
        <ul className={styles.rows}>{matches.map(render)}</ul>
      </section>
    );
  });
};

const retryDelays = [2, 4, 8] as const;

export const GameDetails = ({
  game,
  sample,
  onApply,
  online = false,
  supportsLiveRead = false,
  onBack,
}: GameDetailsProps) => {
  const [cached, setCached] = useState<CachedGameDetails | null>();
  const [logoFailed, setLogoFailed] = useState(false);
  const [live, setLive] = useState<LiveAchievementReport>();
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<{
    message: string;
    attempt: number;
    retryIn?: number;
  }>();
  const liveStates = new Map(
    live?.achievements.map((achievement) => [achievement.id, achievement]),
  );
  useEffect(() => {
    if (!game.appId) return;
    let active = true;
    void window.studio
      .getGameDetails(game.appId)
      .then((details) => {
        if (active) setCached(details);
      })
      .catch(() => {
        if (active) setCached(null);
      });
    return () => {
      active = false;
    };
  }, [game.appId]);
  const [section, setSection] = useState<'achievements' | 'statistics'>('achievements');
  const canRead =
    supportsLiveRead &&
    online &&
    section === 'achievements' &&
    Boolean(cached?.schema?.achievements.length);
  useEffect(() => {
    const appId = game.appId;
    if (!appId || !canRead) return;
    let active = true;
    let nextRead: number | undefined;
    let failures = 0;
    setReadError(undefined);
    const refresh = async () => {
      let nextDelay = 10_000;
      if (document.visibilityState === 'visible') {
        setReading(true);
        try {
          const result = await window.studio.readAchievements(appId);
          failures = 0;
          if (active) {
            setLive(result);
            setReadError(undefined);
          }
        } catch (error: unknown) {
          const retryIn = retryDelays[failures++];
          if (active) {
            const message =
              error instanceof Error ? error.message : 'Could not read Steam achievements';
            setReadError({
              message,
              attempt: failures,
              ...(retryIn === undefined ? {} : { retryIn }),
            });
          }
          if (retryIn === undefined) return;
          nextDelay = retryIn * 1000;
        } finally {
          if (active) setReading(false);
        }
      }
      if (active)
        nextRead = window.setTimeout(() => {
          void refresh();
        }, nextDelay);
    };
    void refresh();
    return () => {
      active = false;
      window.clearTimeout(nextRead);
    };
  }, [game.appId, canRead]);
  const [sort, setSort] = useState<AchievementSort>(() =>
    localStorage.getItem('studio.achievementSort') === 'alphabetical'
      ? 'alphabetical'
      : 'locked-first',
  );
  const [achievementEdits, setAchievementEdits] = useState<Record<string, boolean>>({});
  const [statEdits, setStatEdits] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const achievements = sample?.achievements ?? [];
  const stats = sample?.stats ?? [];
  const unlocked = achievements.filter((achievement) => achievement.unlocked).length;
  const changedAchievements = achievements.filter(
    ({ name, unlocked: current }) =>
      achievementEdits[name] !== undefined && achievementEdits[name] !== current,
  );
  const changedStats = stats.filter(
    ({ id, value }) => statEdits[id] !== undefined && statEdits[id] !== String(value),
  );
  const invalidStats = changedStats.some(({ id }) => {
    const value = statEdits[id] ?? '';
    return (
      !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > 2147483647
    );
  });
  const changeCount = changedAchievements.length + changedStats.length;
  const discard = () => {
    setAchievementEdits({});
    setStatEdits({});
    setReview(false);
  };
  const apply = () => {
    if (!onApply || invalidStats || changeCount === 0) return;
    onApply({
      achievements: achievements.map((item) => ({
        ...item,
        unlocked: achievementEdits[item.name] ?? item.unlocked,
      })),
      stats: stats.map((item) => ({ ...item, value: Number(statEdits[item.id] ?? item.value) })),
    });
    discard();
  };

  return (
    <article className={styles.panel} aria-label={game.name}>
      <header className={styles.hero}>
        {game.artwork && <img src={game.artwork} alt={''} />}
        {onBack && (
          <button
            className={styles.back}
            type={'button'}
            onClick={onBack}
            aria-label={'Back to library'}
            title={'Back to library'}
          >
            <Icon path={mdiArrowLeft} />
            <span>Library</span>
          </button>
        )}
        <div className={styles.meta}>
          {game.appId ? `Steam App ${game.appId} · ${game.status ?? ''}` : 'Sample game'}
        </div>
        <div className={styles.identity}>
          <h1>
            {cached?.logo && !logoFailed ? (
              <img
                className={styles.clearLogo}
                src={cached.logo}
                alt={game.name}
                onError={() => {
                  setLogoFailed(true);
                }}
              />
            ) : (
              game.name
            )}
          </h1>
        </div>
        {sample && (
          <div className={styles.progress}>
            <span>
              {unlocked} / {achievements.length} unlocked
            </span>
            <progress
              max={Math.max(achievements.length, 1)}
              value={unlocked}
              aria-label={'Achievement progress'}
            />
          </div>
        )}
      </header>
      <div className={styles.navigation} role={'group'} aria-label={'Game details view'}>
        {(['achievements', 'statistics'] as const).map((value) => (
          <button
            key={value}
            type={'button'}
            aria-pressed={section === value}
            onClick={() => {
              setSection(value);
            }}
          >
            {value === 'achievements' ? 'Achievements' : 'Statistics'}
          </button>
        ))}
      </div>
      {section === 'achievements' && (sample || cached?.schema?.achievements.length) ? (
        <div className={styles.achievementTools}>
          <div className={studioStyles.theme} role={'group'} aria-label={'Sort achievements'}>
            {(
              [
                { value: 'locked-first', label: 'Locked first', icon: mdiLockOutline },
                {
                  value: 'alphabetical',
                  label: 'Alphabetical',
                  icon: mdiSortAlphabeticalAscending,
                },
              ] as const
            ).map(({ value, label, icon }) => (
              <button
                key={value}
                type={'button'}
                title={label}
                aria-label={label}
                aria-pressed={sort === value}
                onClick={() => {
                  setSort(value);
                  localStorage.setItem('studio.achievementSort', value);
                }}
              >
                <Icon path={icon} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {!sample && cached?.schema ? (
        <section aria-label={'Cached Steam definitions'}>
          <div className={styles.cacheNotice}>
            <p>{live ? 'Steam achievement snapshot · Read only' : 'Steam cache · Read only'}</p>
            {section === 'achievements' && (
              <>
                {!supportsLiveRead && <p>Live reads are unavailable on this platform.</p>}
                {supportsLiveRead && !online && <p>Offline · Live updates paused</p>}
                {canRead && reading && !live && <p role={'status'}>Reading Steam…</p>}
                {canRead && readError && (
                  <p role={'status'}>
                    {readError.retryIn === undefined ? (
                      <>
                        Steam updates stopped after {readError.attempt} failed reads. Reopen
                        Achievements to try again.
                      </>
                    ) : reading ? (
                      <>
                        Retrying Steam (attempt {readError.attempt + 1} of {retryDelays.length + 1}
                        )…
                      </>
                    ) : (
                      <>Steam read failed. Retrying in {readError.retryIn}s.</>
                    )}{' '}
                    {live && 'Showing the last successful snapshot. '}
                    <span title={readError.message}>Steam error details</span>
                  </p>
                )}
              </>
            )}
          </div>
          {section === 'achievements' ? (
            <AchievementList
              entries={cached.schema.achievements}
              sort={sort}
              state={({ id }) => liveStates.get(id)?.unlocked ?? null}
              empty={'No cached achievements.'}
              render={({ id, name, description, icon, lockedIcon }) => {
                const state = liveStates.get(id);
                return (
                  <li className={styles.row} key={id}>
                    {game.appId && (
                      <AchievementIcon
                        appId={game.appId}
                        filename={
                          state?.unlocked === false ? (lockedIcon ?? icon) : (icon ?? lockedIcon)
                        }
                        key={
                          state?.unlocked === false ? (lockedIcon ?? icon) : (icon ?? lockedIcon)
                        }
                        online={online}
                      />
                    )}
                    <div className={styles.copy}>
                      <strong>{name}</strong>
                      <p>{description}</p>
                    </div>
                    <span>
                      {state?.unlocked === true
                        ? 'Unlocked'
                        : state?.unlocked === false
                          ? 'Locked'
                          : 'State unavailable'}
                      {state?.unlocked && state.unlockTime !== null && (
                        <> · {new Date(state.unlockTime * 1000).toLocaleDateString()}</>
                      )}
                    </span>
                  </li>
                );
              }}
            />
          ) : (
            <ul className={styles.rows}>
              {cached.schema.stats.map(({ id, name }) => (
                <li className={styles.row} key={id}>
                  <div className={styles.copy}>
                    <strong>{name}</strong>
                    <p>{id}</p>
                  </div>
                  <span>Value unavailable</span>
                </li>
              ))}
              {cached.schema.stats.length === 0 && (
                <li className={styles.row}>No cached statistics.</li>
              )}
            </ul>
          )}
        </section>
      ) : !sample ? (
        <div className={styles.empty}>
          <Icon path={section === 'achievements' ? mdiTrophyOutline : mdiLockOutline} />
          <h2>
            {section === 'achievements' ? 'Achievement data unavailable' : 'Statistics unavailable'}
          </h2>
          <p>
            {cached === undefined
              ? 'Checking Steam’s local cache…'
              : 'Steam has no readable cached definitions for this game.'}
          </p>
        </div>
      ) : section === 'achievements' ? (
        <AchievementList
          entries={achievements}
          sort={sort}
          state={({ unlocked }) => unlocked}
          empty={'No achievements.'}
          render={({ name, description, unlocked: current }) => {
            const desired = achievementEdits[name] ?? current;
            return (
              <li key={name} className={styles.row}>
                <div className={desired ? styles.unlockedIcon : styles.lockedIcon}>
                  <Icon path={desired ? mdiTrophyOutline : mdiLockOutline} />
                </div>
                <div className={styles.copy}>
                  <strong>{name}</strong>
                  <p>{description}</p>
                </div>
                <label className={styles.state}>
                  {current !== desired ? 'Pending change' : current ? 'Unlocked' : 'Locked'}
                  <input
                    type={'checkbox'}
                    checked={desired}
                    aria-label={`Unlock ${name}`}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setAchievementEdits((previous) => ({ ...previous, [name]: checked }));
                      setReview(false);
                    }}
                  />
                </label>
              </li>
            );
          }}
        />
      ) : (
        <ul className={styles.rows} aria-label={'Statistics'}>
          {stats.map(({ id, name, value }) => (
            <li key={id} className={styles.row}>
              <label className={styles.copy} htmlFor={`stat-${id}`}>
                <strong>{name}</strong>
                <p>
                  {id} · Integer · Current value {value}
                </p>
              </label>
              <input
                id={`stat-${id}`}
                type={'number'}
                min={0}
                max={2147483647}
                step={1}
                value={statEdits[id] ?? String(value)}
                onChange={(event) => {
                  const next = event.target.value;
                  setStatEdits((previous) => ({ ...previous, [id]: next }));
                  setReview(false);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {sample && (
        <footer className={styles.footer}>
          {invalidStats && <p role={'alert'}>Enter a whole number from 0 to 2,147,483,647.</p>}
          {review && changeCount > 0 && (
            <section className={styles.review} aria-label={'Review sample changes'}>
              <h2>Review sample changes</h2>
              <ul>
                {changedAchievements.map(({ name }) => (
                  <li key={name}>
                    {achievementEdits[name] ? 'Unlock' : 'Reset'} {name}
                  </li>
                ))}
                {changedStats.map(({ id, name, value }) => (
                  <li key={id}>
                    {name}: {value} → {statEdits[id]}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className={styles.actions}>
            <span role={'status'}>
              <Icon path={mdiCheckCircleOutline} />{' '}
              {changeCount ? `${String(changeCount)} pending` : 'No pending changes'}
            </span>
            <button type={'button'} disabled={changeCount === 0} onClick={discard}>
              Discard
            </button>
            <button
              type={'button'}
              disabled={changeCount === 0 || invalidStats}
              onClick={
                review
                  ? apply
                  : () => {
                      setReview(true);
                    }
              }
            >
              {review ? 'Apply to sample' : 'Review changes'}
            </button>
          </div>
        </footer>
      )}
    </article>
  );
};
