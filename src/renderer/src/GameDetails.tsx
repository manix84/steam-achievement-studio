import { AchievementCount, type AchievementTotals } from './AchievementCount.js';
import { achievementTotals } from '../../shared/achievementTotals.js';
import { BusyButton } from './BusyButton.js';
import { canSetStat } from '../../shared/statBounds.js';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CachedGameDetails, CachedStat } from '../../shared/studioApi.js';
import type {
  AchievementWrite,
  LiveAchievementReport,
} from '../../shared/schemas/steamProtocol.js';
import { AchievementIcon } from './AchievementIcon.js';
import {
  mdiArrowLeft,
  mdiArrowDown,
  mdiLockOutline,
  mdiLockOpenOutline,
  mdiTrophyOutline,
  mdiCheckCircleOutline,
  mdiSortAlphabeticalAscending,
  mdiRefresh,
  mdiEarth,
  mdiDiamondStone,
  mdiChevronDown,
} from '@mdi/js';
import { sortAchievements, type AchievementSort } from './achievementSort.js';
import { toggleAchievementDraft } from './achievementDraft.js';
import { AchievementProgress } from './AchievementProgress.js';
import { StatControls } from './StatControls.js';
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
  cachedTotals?: AchievementTotals | undefined;
  cachedAccount?: string | undefined;
  onSnapshot?: (report: LiveAchievementReport) => void;
}

const Icon = ({ path }: { path: string }) => (
  <svg aria-hidden={true} viewBox={'0 0 24 24'} width={26} height={26}>
    <path fill={'currentColor'} d={path} />
  </svg>
);

const AchievementList = <T extends { name: string; groupId?: string | null }>({
  entries,
  achievementGroups,
  sort,
  state,
  render,
  empty,
  rarity,
}: {
  entries: readonly T[];
  achievementGroups?: readonly { id: string; name: string }[];
  sort: AchievementSort;
  state: (entry: T) => boolean | null;
  render: (entry: T) => ReactNode;
  empty: string;
  rarity?: (entry: T) => number | undefined;
}) => {
  if (entries.length === 0) return <p className={styles.cacheNotice}>{empty}</p>;
  if (achievementGroups?.length) {
    const declaredIds = new Set(achievementGroups.map(({ id }) => id));
    const unknownIds = [
      ...new Set(
        entries
          .map(({ groupId }) => groupId)
          .filter((id): id is string => typeof id === 'string' && !declaredIds.has(id)),
      ),
    ];
    const sets = [
      { id: null, name: 'Base Game' },
      ...achievementGroups,
      ...unknownIds.map((id) => ({ id, name: `Achievement Set ${id}` })),
    ]
      .map((group) => ({
        ...group,
        entries: entries.filter(({ groupId }) => (groupId ?? null) === group.id),
      }))
      .filter(({ entries: setEntries }) => setEntries.length > 0);
    return (
      <div className={styles.achievementSets} aria-label={'Achievement sets'}>
        {sets.map(({ id, name, entries: setEntries }, index) => (
          <AchievementSet
            key={id ?? 'base-game'}
            name={name}
            entries={setEntries}
            sort={sort}
            state={state}
            {...(rarity && { rarity })}
            render={render}
            initiallyOpen={index === 0}
          />
        ))}
      </div>
    );
  }
  if (sort !== 'locked-first') {
    return (
      <ul className={styles.rows} aria-label={'Achievements'}>
        {sortAchievements(entries, sort, state, rarity).map(render)}
      </ul>
    );
  }
  const stateGroups = [
    { label: 'Locked', icon: mdiLockOutline, value: false },
    { label: 'Unlocked', icon: mdiLockOpenOutline, value: true },
    { label: 'State unavailable', icon: mdiTrophyOutline, value: null },
  ];
  return stateGroups.map(({ label, icon, value }) => {
    const matches = entries.filter((entry) => state(entry) === value);
    if (matches.length === 0) return null;
    return (
      <section key={label} aria-label={label}>
        <h2 className={styles.sectionHeading}>
          <Icon path={icon} />
          {label}
          <span className={styles.sectionCount}>{matches.length}</span>
        </h2>
        <ul className={styles.rows}>{matches.map(render)}</ul>
      </section>
    );
  });
};

const AchievementSet = <T extends { name: string; groupId?: string | null }>({
  name,
  entries,
  sort,
  state,
  rarity,
  render,
  initiallyOpen,
}: {
  name: string;
  entries: readonly T[];
  sort: AchievementSort;
  state: (entry: T) => boolean | null;
  rarity?: (entry: T) => number | undefined;
  render: (entry: T) => ReactNode;
  initiallyOpen: boolean;
}) => {
  const [open, setOpen] = useState(initiallyOpen);
  const unlocked = entries.filter((entry) => state(entry) === true).length;
  const hasKnownState = entries.some((entry) => state(entry) !== null);
  const percent = entries.length === 0 ? 0 : Math.round((unlocked / entries.length) * 100);
  return (
    <details
      className={styles.achievementSet}
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary>
        <span className={styles.setIdentity}>
          <Icon path={mdiTrophyOutline} />
          <span>
            <strong>{name}</strong>
            <small>
              {hasKnownState
                ? `${String(unlocked)} / ${String(entries.length)} unlocked (${String(percent)}%)`
                : `${String(entries.length)} achievements`}
            </small>
          </span>
        </span>
        <progress
          aria-label={`${name} progress`}
          value={hasKnownState ? unlocked : 0}
          max={entries.length || 1}
        />
        <Icon path={mdiChevronDown} />
      </summary>
      <AchievementList
        entries={entries}
        sort={sort}
        state={state}
        {...(rarity && { rarity })}
        empty={'No achievements in this set.'}
        render={render}
      />
    </details>
  );
};

const retryDelays = [2, 4, 8] as const;

export const GameDetails = ({
  game,
  sample,
  onApply,
  online = false,
  supportsLiveRead = false,
  onBack,
  onSnapshot,
  cachedAccount,
  cachedTotals,
}: GameDetailsProps) => {
  const [cached, setCached] = useState<CachedGameDetails | null>();
  const [logoFailed, setLogoFailed] = useState(false);
  const [freshSnapshot, setLive] = useState<LiveAchievementReport>();
  const [savedSnapshot, setSavedSnapshot] = useState<LiveAchievementReport | null>();
  const cachedSnapshot =
    savedSnapshot?.accountBinding === cachedAccount ? savedSnapshot : undefined;
  const webSnapshot = cached?.webSnapshot;
  const live = freshSnapshot ?? webSnapshot ?? cachedSnapshot;
  useEffect(() => {
    if (!cachedAccount || !game.appId) return;
    let active = true;
    void window.studio
      .getCachedGameSnapshot(cachedAccount, game.appId)
      .then((snapshot) => {
        if (active) setSavedSnapshot(snapshot);
      })
      .catch(() => {
        if (active) setSavedSnapshot(null);
      });
    return () => {
      active = false;
    };
  }, [cachedAccount, game.appId]);
  const [rarity, setRarity] = useState<{ id: string; percent: number }[]>([]);
  const rarities = new Map(rarity.map(({ id, percent }) => [id, percent]));
  const statValues = new Map(live?.stats.map(({ id, value }) => [id, value]));
  useEffect(() => {
    if (!game.appId) return;
    let active = true;
    void window.studio
      .getAchievementRarity(game.appId)
      .then((data) => {
        if (active) setRarity(data);
      })
      .catch(() => {
        if (active) setRarity([]);
      });
    return () => {
      active = false;
    };
  }, [game.appId, online]);
  const [draft, setDraft] = useState<AchievementWrite>();
  const [editorRevision, setEditorRevision] = useState(0);
  const [committing, setCommitting] = useState(false);
  const [commitMessage, setCommitMessage] = useState<string>();
  const [reading, setReading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const initialReadStarted = useRef(false);
  const readInFlight = useRef(false);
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
  }, [game.appId, online]);
  const canRead =
    supportsLiveRead &&
    cached?.writeEnabled &&
    online &&
    Boolean(cached.schema?.achievements.length || cached.schema?.stats.length) &&
    !committing;
  const refresh = useCallback(
    async (manual = false) => {
      const appId = game.appId;
      if (!appId || !canRead || readInFlight.current) return;
      readInFlight.current = true;
      setReading(true);
      if (manual) setReadError(undefined);
      try {
        const snapshot = await window.studio.readAchievements(appId);
        setLive(snapshot);
        onSnapshot?.(snapshot);
        setReadError(undefined);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Could not read Steam achievements';
        setReadError((previous) => {
          const attempt = manual ? 1 : (previous?.attempt ?? 0) + 1;
          const retryIn = retryDelays[attempt - 1];
          return { message, attempt, ...(retryIn === undefined ? {} : { retryIn }) };
        });
      } finally {
        readInFlight.current = false;
        setReading(false);
      }
    },
    [game.appId, canRead, onSnapshot],
  );
  useEffect(() => {
    if (!canRead || initialReadStarted.current) return;
    initialReadStarted.current = true;
    void refresh();
  }, [canRead, refresh]);
  useEffect(() => {
    if (!autoRefresh || !canRead || reading) return;
    if (readError && readError.retryIn === undefined) return;
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          if (document.visibilityState === 'visible') void refresh();
          else schedule();
        },
        (readError?.retryIn ?? 10) * 1000,
      );
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
    };
  }, [autoRefresh, canRead, reading, readError, refresh]);
  const [sort, setSort] = useState<AchievementSort>(() => {
    const saved = localStorage.getItem('studio.achievementSort');
    return saved === 'alphabetical' || saved === 'rarity' ? saved : 'locked-first';
  });
  const staleDraft =
    draft !== undefined &&
    (live?.accountBinding !== draft.accountBinding ||
      draft.changes.some(({ id, original }) => liveStates.get(id)?.unlocked !== original) ||
      (draft.statChanges ?? []).some(({ id, original }) => statValues.get(id) !== original));
  const statDefinitions = new Map(cached?.schema?.stats.map((stat) => [stat.id, stat]));
  const blockedStatDraft =
    draft?.statChanges?.some(({ id, original, desired }) => {
      const stat = statDefinitions.get(id);
      return !stat || !canSetStat(stat, original, desired);
    }) ?? false;
  const linkedStatIds = new Set(
    cached?.schema?.achievements.map(({ progress }) => progress?.statId),
  );
  const unlinkedStats = [...statDefinitions.values()].filter(({ id }) => !linkedStatIds.has(id));
  const statEditor = (stat: CachedStat) => {
    const current = statValues.get(stat.id) ?? null;
    const pending = draft?.statChanges?.find(({ id }) => id === stat.id)?.desired;
    const stage = (value: number) => {
      if (!freshSnapshot || current === null || staleDraft || committing) return;
      const desired = stat.kind === 'float' ? Math.fround(value) : value;
      setDraft((previous) => {
        const statChanges = (previous?.statChanges ?? []).filter(({ id }) => id !== stat.id);
        if (desired !== current && statChanges.length < 100) {
          statChanges.push({ id: stat.id, original: current, desired });
        }
        const changes = previous?.changes ?? [];
        return changes.length || statChanges.length
          ? {
              appId: String(freshSnapshot.appId),
              accountBinding: freshSnapshot.accountBinding,
              changes,
              statChanges,
            }
          : undefined;
      });
      setCommitMessage(undefined);
    };
    return {
      stat,
      current,
      pending,
      onStage:
        online &&
        freshSnapshot &&
        cached?.writeEnabled &&
        !staleDraft &&
        !committing &&
        (pending !== undefined || (draft?.statChanges?.length ?? 0) < 100)
          ? stage
          : undefined,
    };
  };
  const commitLive = async () => {
    if (!draft || staleDraft || blockedStatDraft || reading || !online || !cached?.writeEnabled)
      return;
    setCommitting(true);
    setCommitMessage(undefined);
    try {
      const result = await window.studio.writeAchievement(draft);
      if (result) {
        setLive(result);
        onSnapshot?.(result);
        setDraft(undefined);
        setEditorRevision((revision) => revision + 1);
        setCommitMessage('Steam confirmed the requested changes.');
      }
    } catch (error: unknown) {
      setLive(undefined);
      setDraft(undefined);
      setCommitMessage(
        error instanceof Error ? error.message : 'Steam could not verify the change.',
      );
    } finally {
      setCommitting(false);
    }
  };
  const [achievementEdits, setAchievementEdits] = useState<Record<string, boolean>>({});
  const [statEdits, setStatEdits] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const achievements = sample?.achievements ?? [];
  const stats = sample?.stats ?? [];
  const headerTotals = sample
    ? {
        unlocked: achievements.filter(({ unlocked }) => unlocked).length,
        total: achievements.length,
      }
    : ((live ? achievementTotals(live, 0) : undefined) ?? cachedTotals);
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

  const panel = useRef<HTMLElement>(null);
  const focusFirstEdit = () => {
    const edit = panel.current?.querySelector<HTMLElement>('[data-pending-edit="true"]');
    if (!edit) return;
    const details = edit.closest('details');
    if (details) details.open = true;
    const control = edit.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled)');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    (edit.closest('li') ?? edit).scrollIntoView({
      block: 'center',
      behavior: reduceMotion ? 'instant' : 'smooth',
    });
    (control ?? edit).focus({ preventScroll: true });
  };

  return (
    <article ref={panel} className={styles.panel} aria-label={game.name}>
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
        {(draft || changeCount > 0) && (
          <button
            className={styles.jumpToEdit}
            type={'button'}
            onClick={focusFirstEdit}
            aria-label={'Jump to first pending edit'}
            title={'Jump to first pending edit'}
          >
            <Icon path={mdiArrowDown} />
            <span>First edit</span>
          </button>
        )}
        <div className={styles.gameAchievementCount}>
          <AchievementCount totals={headerTotals} />
        </div>
      </header>
      {(sample || cached?.schema) && (
        <div className={styles.achievementHeader}>
          <div className={styles.achievementTools}>
            {cached?.schema && supportsLiveRead && (
              <div className={styles.refreshControls}>
                <BusyButton
                  className={styles.back}
                  type={'button'}
                  disabled={!canRead}
                  busy={reading}
                  onClick={() => {
                    void refresh(true);
                  }}
                >
                  <Icon path={mdiRefresh} /> Refresh
                </BusyButton>
                <label className={studioStyles.network}>
                  <input
                    className={studioStyles.switch}
                    type={'checkbox'}
                    role={'switch'}
                    checked={autoRefresh}
                    disabled={!online}
                    onChange={(event) => {
                      setAutoRefresh(event.target.checked);
                    }}
                  />
                  Auto-refresh
                </label>
              </div>
            )}
            {(sample || Boolean(cached?.schema?.achievements.length)) && (
              <div className={styles.achievementSort}>
                <div className={studioStyles.theme} role={'group'} aria-label={'Sort achievements'}>
                  {(
                    [
                      { value: 'locked-first', label: 'Locked first', icon: mdiLockOutline },
                      {
                        value: 'alphabetical',
                        label: 'Alphabetical',
                        icon: mdiSortAlphabeticalAscending,
                      },
                      { value: 'rarity', label: 'Rarity (rarest first)', icon: mdiDiamondStone },
                    ] as const
                  ).map(({ value, label, icon }) => (
                    <button
                      key={value}
                      type={'button'}
                      title={label}
                      aria-label={label}
                      aria-pressed={sort === value}
                      disabled={value === 'rarity' && !game.appId}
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
            )}
          </div>
          {cached?.schema && (
            <div className={styles.achievementNotices}>
              {!supportsLiveRead ? (
                <p>Live reads are unavailable on this platform.</p>
              ) : !online ? (
                <p>
                  {cachedSnapshot
                    ? 'Offline · Showing the last saved snapshot'
                    : 'Offline · Live updates paused'}
                </p>
              ) : !freshSnapshot && cachedSnapshot ? (
                <p>Showing the last saved snapshot</p>
              ) : null}
              {sort === 'rarity' && rarity.length === 0 && (
                <p>Global unlock percentages are unavailable.</p>
              )}
              {canRead && readError && (
                <p role={'status'}>
                  {!autoRefresh ? (
                    'Steam read failed. Use Refresh to try again.'
                  ) : readError.retryIn === undefined ? (
                    <>
                      Steam updates stopped after {readError.attempt} failed reads. Reopen this game
                      or select Refresh to try again.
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
            </div>
          )}
        </div>
      )}
      {!sample && cached?.schema ? (
        <section aria-label={'Cached Steam definitions'}>
          <AchievementList
            entries={cached.schema.achievements}
            {...(cached.schema.groups && { achievementGroups: cached.schema.groups })}
            sort={sort}
            state={({ id }) => liveStates.get(id)?.unlocked ?? null}
            rarity={({ id }) => rarities.get(id)}
            empty={'No cached achievements.'}
            render={({ id, name, description, icon, lockedIcon, permission, progress, hidden }) => {
              const state = liveStates.get(id);
              const percent = rarities.get(id);
              const linkedStat = progress && statDefinitions.get(progress.statId);
              const progressValue = progress ? statValues.get(progress.statId) : undefined;
              const pending = draft?.changes.find((change) => change.id === id);
              const displayedUnlocked = pending?.desired ?? state?.unlocked;
              const stateLabel = pending
                ? pending.desired
                  ? 'Unlock pending'
                  : 'Reset pending'
                : state?.unlocked
                  ? 'Currently unlocked'
                  : 'Currently locked';
              return (
                <li key={id}>
                  <div className={[styles.row, styles.achievementRow].join(' ')}>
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
                      {hidden && <p>Hidden in Steam</p>}
                      {progress && typeof progressValue === 'number' && (
                        <AchievementProgress
                          key={editorRevision}
                          name={name}
                          target={progress.max}
                          minimum={progress.min}
                          value={progressValue}
                          editor={linkedStat ? statEditor(linkedStat) : undefined}
                        />
                      )}
                    </div>
                    <div className={styles.achievementMeta}>
                      {percent !== undefined && (
                        <span className={styles.rarity} title={'Global Steam unlock percentage'}>
                          <Icon path={mdiEarth} />
                          {percent.toFixed(1)}%
                        </span>
                      )}
                      <span>
                        {pending
                          ? pending.desired
                            ? 'Pending - Unlocked'
                            : 'Pending - Locked'
                          : state?.unlocked === true
                            ? 'Unlocked'
                            : state?.unlocked === false
                              ? 'Locked'
                              : 'State unavailable'}
                        {!pending && state?.unlocked && state.unlockTime !== null && (
                          <> · {new Date(state.unlockTime * 1000).toLocaleDateString()}</>
                        )}
                      </span>
                    </div>
                    {freshSnapshot && typeof state?.unlocked === 'boolean' && permission === 0 && (
                      <button
                        className={styles.stageChange}
                        data-pending-edit={Boolean(pending)}
                        type={'button'}
                        aria-pressed={Boolean(pending)}
                        data-unlocked={displayedUnlocked}
                        title={
                          stateLabel +
                          (pending ? ' · Click to discard' : ' · Click to stage a change')
                        }
                        disabled={
                          committing ||
                          (!pending && (staleDraft || (draft?.changes.length ?? 0) >= 100))
                        }
                        aria-label={
                          pending
                            ? `${stateLabel} for ${name}. Clear change`
                            : `${stateLabel}: ${name}. Stage ${state.unlocked ? 'reset' : 'unlock'}`
                        }
                        onClick={() => {
                          const original = state.unlocked;
                          if (typeof original !== 'boolean') return;
                          setDraft((previous) =>
                            toggleAchievementDraft(
                              previous,
                              {
                                appId: String(freshSnapshot.appId),
                                accountBinding: freshSnapshot.accountBinding,
                              },
                              id,
                              original,
                            ),
                          );
                          setCommitMessage(undefined);
                        }}
                      >
                        <Icon path={displayedUnlocked ? mdiLockOpenOutline : mdiLockOutline} />
                      </button>
                    )}
                  </div>
                </li>
              );
            }}
          />
          {unlinkedStats.length > 0 && (
            <details key={editorRevision} className={styles.linkedStat}>
              <summary>Other game statistics</summary>
              <ul className={styles.rows}>
                {unlinkedStats.map((stat) => (
                  <li
                    key={stat.id}
                    data-pending-edit={draft?.statChanges?.some(({ id }) => id === stat.id)}
                    tabIndex={-1}
                  >
                    <StatControls {...statEditor(stat)} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      ) : !sample ? (
        <div className={styles.empty}>
          <Icon path={mdiTrophyOutline} />
          <h2>Achievement data unavailable</h2>
          <p>
            {cached === undefined
              ? 'Checking Steam’s local cache…'
              : 'Steam has no readable cached definitions for this game.'}
          </p>
        </div>
      ) : (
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
                    data-pending-edit={current !== desired}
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
      )}
      {sample && stats.length > 0 && (
        <details className={styles.linkedStat}>
          <summary>Sample statistics</summary>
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
                  data-pending-edit={statEdits[id] !== undefined && statEdits[id] !== String(value)}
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
        </details>
      )}
      {!sample && live && (
        <footer className={styles.footer}>
          <div className={styles.actions}>
            <span role={'status'}>
              {draft ? (
                <>
                  {draft.changes.length + (draft.statChanges?.length ?? 0)} pending ·{' '}
                  {draft.changes.filter(({ desired }) => desired).length} unlocks ·{' '}
                  {draft.changes.filter(({ desired }) => !desired).length} resets ·{' '}
                  {draft.statChanges?.length ?? 0} stat changes
                </>
              ) : (
                'No pending changes'
              )}
            </span>
            <button
              type={'button'}
              disabled={!draft || committing}
              onClick={() => {
                setDraft(undefined);
                setEditorRevision((revision) => revision + 1);
                setCommitMessage(undefined);
              }}
            >
              Discard
            </button>
            <BusyButton
              type={'button'}
              busy={committing}
              disabled={
                !draft ||
                staleDraft ||
                blockedStatDraft ||
                !cached?.writeEnabled ||
                !online ||
                reading
              }
              onClick={() => {
                void commitLive();
              }}
            >
              Commit changes
            </BusyButton>
          </div>
          {staleDraft && (
            <p role={'alert'}>Steam’s state changed. Discard and stage the changes again.</p>
          )}
          {draft && !cached?.writeEnabled && <p>Steam writes are unavailable on this platform.</p>}
          {(draft?.changes.length === 100 || draft?.statChanges?.length === 100) && (
            <p>Commit or discard this batch before staging more changes.</p>
          )}
          {commitMessage && <p role={'status'}>{commitMessage}</p>}
        </footer>
      )}
      {!sample && !live && commitMessage && <p role={'status'}>{commitMessage}</p>}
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
