import { BusyButton } from './BusyButton.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  mdiControllerClassicOutline,
  mdiHistory,
  mdiRefresh,
  mdiSortAlphabeticalAscending,
  mdiSortAlphabeticalDescending,
  mdiSortNumericAscending,
  mdiSortNumericDescending,
} from '@mdi/js';
import type {
  CachedAchievementCounts,
  PreferencesPage,
  StudioApi,
  StudioMode,
} from '../../shared/studioApi.js';
import type { LiveAchievementReport, SteamDiagnostic } from '../../shared/schemas/steamProtocol.js';
import styles from './studio.module.scss';
import panelStyles from './gameDetails.module.scss';
import { Preferences } from './Preferences.js';
import { HeaderControls, readTheme } from './appearance.js';
import { AchievementCount } from './AchievementCount.js';
import { achievementTotals } from '../../shared/achievementTotals.js';
import { GameRow } from './GameRow.js';
import { GameDetails, type SampleData } from './GameDetails.js';
import {
  compareGames,
  groupByCompletion,
  isCompletionSort,
  readLibrarySort,
  type LibrarySort,
} from './librarySort.js';

declare global {
  interface Window {
    studio: StudioApi;
  }
}

const games: { name: string; sample: SampleData }[] = [
  {
    name: 'Signal Ridge',
    sample: {
      achievements: [
        { name: 'First contact', description: 'Bring the ridge relay online.', unlocked: true },
        { name: 'Above the clouds', description: 'Reach the summit before dawn.', unlocked: false },
        { name: 'Clear signal', description: 'Restore all three relay stations.', unlocked: false },
      ],
      stats: [
        { name: 'Relays restored', id: 'RELAYS_RESTORED', value: 1 },
        { name: 'Signals decoded', id: 'SIGNALS_DECODED', value: 7 },
      ],
    },
  },
  {
    name: 'Harbour Light',
    sample: {
      achievements: [
        { name: 'Safe harbour', description: 'Guide a ship safely into port.', unlocked: false },
      ],
      stats: [{ name: 'Ships guided', id: 'SHIPS_GUIDED', value: 0 }],
    },
  },
];

const LocalLibrary = ({ online, debug }: { online: boolean; debug: boolean }) => {
  const [selected, setSelected] = useState<{
    appId: string;
    name: string;
    artwork: string | null;
    status: string;
  }>();
  const [achievementCounts, setAchievementCounts] = useState<CachedAchievementCounts>();
  const refreshInFlight = useRef(false);
  const observedSnapshot = useRef(0);
  const recordAchievementCount = useCallback((snapshot: LiveAchievementReport) => {
    const observedAt = Date.now();
    observedSnapshot.current += 1;
    const totals = achievementTotals(snapshot, observedAt);
    setAchievementCounts((previous) => {
      const cache =
        previous?.account === snapshot.accountBinding
          ? previous
          : { account: snapshot.accountBinding, byApp: {} };
      return totals ? { ...cache, byApp: { ...cache.byApp, [snapshot.appId]: totals } } : cache;
    });
  }, []);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'installed' | 'played' | 'owned'>(() => {
    const saved = localStorage.getItem('studio.libraryFilter');
    return saved === 'installed' || saved === 'played' || saved === 'owned' ? saved : 'all';
  });
  const [sort, setSort] = useState<LibrarySort>(() =>
    readLibrarySort(localStorage.getItem('studio.librarySort')),
  );
  const [report, setReport] = useState<SteamDiagnostic>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const query = search.trim().toLowerCase();
  const matches = ({ appId, name }: { appId: string; name: string | null }) =>
    appId.includes(query) || (name?.toLowerCase().includes(query) ?? false);
  const installed =
    filter === 'played' || filter === 'owned'
      ? []
      : (report?.installedLibrary?.games.filter(matches).sort((a, b) => compareGames(a, b, sort)) ??
        []);
  const played =
    filter === 'installed' || filter === 'owned'
      ? []
      : (report?.installedLibrary?.previouslyPlayed
          .filter(matches)
          .sort((a, b) => compareGames(a, b, sort)) ?? []);

  const localApps = report?.installedLibrary;
  const ownedGames = achievementCounts?.ownedGames;
  const knownLocalIds = new Set([
    ...(localApps?.games ?? []).map(({ appId }) => appId),
    ...(localApps?.previouslyPlayed ?? []).map(({ appId }) => appId),
  ]);
  const owned =
    filter === 'all' || filter === 'owned'
      ? (ownedGames ?? [])
          .filter((game) => !knownLocalIds.has(game.appId) && matches(game))
          .sort((a, b) => compareGames(a, b, sort))
      : [];
  const installedStatus = 'Installed';
  const playedStatus = 'Previously played';
  const ownedStatus = 'Owned';
  const byCompletion = isCompletionSort(sort)
    ? groupByCompletion(
        [
          ...installed.map((game) => ({ ...game, status: installedStatus })),
          ...played.map((game) => ({ ...game, status: playedStatus })),
          ...owned.map((game) => ({ ...game, status: ownedStatus })),
        ],
        (appId) => achievementCounts?.byApp[appId],
        sort === 'completion-asc',
      )
    : null;
  const matchingCount = installed.length + played.length + owned.length;
  const [webProgress, setWebProgress] = useState<{ checked: number; total: number }>();
  const [webNotice, setWebNotice] = useState('');
  const onlineRef = useRef(online);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);
  useEffect(
    () =>
      window.studio.onSteamWebProgress((progress) => {
        if (!onlineRef.current) return;
        setWebProgress({ checked: progress.checked, total: progress.total });
        setAchievementCounts((previous) => {
          if (previous && previous.account !== progress.account) return previous;
          const byApp = { ...previous?.byApp };
          if (progress.count && !byApp[progress.count.appId])
            byApp[progress.count.appId] = progress.count.totals;
          return {
            ...previous,
            account: progress.account,
            byApp,
            ...(progress.ownedGames && { ownedGames: progress.ownedGames }),
          };
        });
      }),
    [],
  );
  useEffect(() => {
    if (!online || !localApps || loading) {
      setWebProgress(undefined);
      return;
    }
    let active = true;
    setWebNotice('');
    const ids = [...localApps.games, ...localApps.previouslyPlayed].map(({ appId }) => appId);
    void window.studio
      .syncSteamWeb(ids)
      .then((result) => {
        if (!active) return;
        if (result === 'restricted')
          setWebNotice(
            'Steam declined the request. Check the API key and game details visibility.',
          );
        if (result === 'rate-limited')
          setWebNotice(
            'Steam is rate-limiting the sync. Progress is saved. Try Refresh all later.',
          );
        if (result === 'failed') setWebNotice('Steam Web API sync stopped. Refresh all to retry.');
      })
      .catch(() => {
        if (active) setWebNotice('Steam Web API sync could not start.');
      })
      .finally(() => {
        if (active) setWebProgress(undefined);
      });
    return () => {
      active = false;
    };
  }, [online, localApps, loading]);

  const refresh = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    const snapshotVersion = observedSnapshot.current;
    setLoading(true);
    setFailed(false);
    try {
      const [library, counts] = await Promise.allSettled([
        window.studio.getDiagnostics(),
        window.studio.getCachedAchievementCounts(),
      ]);
      if (library.status === 'fulfilled') setReport(library.value);
      else setFailed(true);
      if (counts.status === 'fulfilled' && counts.value) {
        const cached = counts.value;
        const snapshotArrived = observedSnapshot.current !== snapshotVersion;
        setAchievementCounts((previous) => {
          if (!previous) return cached;
          if (previous.account !== cached.account) return snapshotArrived ? previous : cached;
          const byApp = { ...previous.byApp };
          for (const [id, totals] of Object.entries(cached.byApp)) {
            if (totals && totals.observedAt > (byApp[id]?.observedAt ?? 0)) byApp[id] = totals;
          }
          return { ...previous, ...cached, byApp };
        });
      }
    } finally {
      refreshInFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedId = selected?.appId;
  const cachedAccount = achievementCounts?.account;
  const hasSelectedCount =
    selectedId !== undefined && achievementCounts?.byApp[selectedId] !== undefined;
  useEffect(() => {
    if (!online || !selectedId || !cachedAccount || hasSelectedCount) return;
    let active = true;
    void window.studio
      .getCommunityAchievementCount(selectedId)
      .then((result) => {
        if (!active || !result || result.account !== cachedAccount) return;
        setAchievementCounts((previous) =>
          previous?.account === result.account && !previous.byApp[selectedId]
            ? { ...previous, byApp: { ...previous.byApp, [selectedId]: result.totals } }
            : previous,
        );
      })
      .catch(() => {
        // Steam Community may not expose this game's data.
      });
    return () => {
      active = false;
    };
  }, [online, selectedId, cachedAccount, hasSelectedCount]);

  const refreshButton = (label: string) => (
    <BusyButton
      type={'button'}
      busy={loading}
      onClick={() => {
        void refresh();
      }}
    >
      {label}
    </BusyButton>
  );

  const renderGame = ({
    appId,
    name,
    status,
  }: {
    appId: string;
    name: string | null;
    status: string;
  }) => (
    <GameRow
      key={appId}
      appId={appId}
      name={name}
      online={online}
      achievementTotals={achievementCounts?.byApp[appId]}
      onSelect={(artwork) => {
        setSelected({ appId, name: name ?? 'Unknown Steam app', artwork, status });
      }}
    />
  );

  if (debug) {
    return (
      <main className={styles.details}>
        <h1>Debug</h1>
        <h2>Steam diagnostics</h2>
        {refreshButton('Refresh diagnostics')}
        {loading && <p role={'status'}>Checking Steam…</p>}
        {failed && <p role={'alert'}>Steam diagnostics failed.</p>}
        {report && (
          <>
            <dl>
              <dt>Platform</dt>
              <dd>
                {report.platform} · {report.architecture}
              </dd>
              <dt>Installation</dt>
              <dd>{report.installationPath ?? 'Not found'}</dd>
              <dt>Steam process</dt>
              <dd>
                {report.processDetectionError ?? (report.running ? 'Running' : 'Not detected')}
              </dd>
              <dt>Native library</dt>
              <dd>{report.nativeLibraryPath ?? 'Not found'}</dd>
              <dt>Live Steam connection</dt>
              <dd>{report.capabilities.steamConnection ? 'Available' : 'Unavailable'}</dd>
              <dt>Skipped library or play history files</dt>
              <dd>{report.installedLibrary?.skipped ?? 'Unavailable'}</dd>
            </dl>
            {report.limitations.length > 0 && (
              <ul>
                {report.limitations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    );
  }

  if (selected) {
    return (
      <main className={styles.details}>
        <GameDetails
          game={selected}
          key={selected.appId}
          online={online}
          cachedAccount={achievementCounts?.account}
          cachedTotals={achievementCounts?.byApp[selected.appId]}
          onSnapshot={recordAchievementCount}
          supportsLiveRead={report?.platform === 'macos'}
          onBack={() => {
            setSelected(undefined);
          }}
        />
      </main>
    );
  }

  return (
    <main className={styles.details}>
      <article className={[panelStyles.panel, styles.libraryPanel].join(' ')}>
        <header className={styles.libraryHeading}>
          <svg aria-hidden={true} viewBox={'0 0 24 24'} width={24} height={24}>
            <path fill={'currentColor'} d={mdiControllerClassicOutline} />
          </svg>
          <h1>Steam library</h1>
          {report?.installedLibrary && (
            <span className={panelStyles.sectionCount} role={'status'}>
              {matchingCount} matching apps
            </span>
          )}
        </header>
        {(loading || failed || (report && !report.installationPath)) && (
          <div className={panelStyles.cacheNotice}>
            {loading && <p role={'status'}>Scanning your Steam library…</p>}
            {failed && (
              <>
                <p role={'alert'}>Could not scan your Steam library.</p>
                {refreshButton('Retry scan')}
              </>
            )}
            {!loading && !failed && report && !report.installationPath && (
              <>
                <p>Steam was not found in the usual locations.</p>
                {refreshButton('Scan again')}
              </>
            )}
          </div>
        )}
        {report?.installationPath && report.installedLibrary && (
          <section>
            <div className={styles.libraryListToolbar}>
              <label className={styles.libraryField}>
                <span>Search by name or App ID</span>
                <input
                  id={'installed-search'}
                  type={'search'}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                  }}
                />
              </label>
              <label className={styles.libraryField}>
                <span>Show</span>
                <select
                  id={'library-filter'}
                  value={filter}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (
                      value === 'all' ||
                      value === 'installed' ||
                      value === 'played' ||
                      value === 'owned'
                    ) {
                      setFilter(value);
                      localStorage.setItem('studio.libraryFilter', value);
                    }
                  }}
                >
                  <option value={'all'}>All local entries</option>
                  <option value={'installed'}>Installed</option>
                  <option value={'played'}>Previously played, not found installed</option>
                  {ownedGames && <option value={'owned'}>Owned, not found locally</option>}
                </select>
              </label>
              <BusyButton
                className={styles.libraryRefresh}
                type={'button'}
                title={'Refresh from local Steam files and saved snapshots'}
                onClick={() => {
                  void refresh();
                }}
                busy={loading || webProgress !== undefined}
              >
                <svg aria-hidden={true} viewBox={'0 0 24 24'} width={18} height={18}>
                  <path fill={'currentColor'} d={mdiRefresh} />
                </svg>
                Refresh all
              </BusyButton>
              <div className={styles.theme} role={'group'} aria-label={'Sort games'}>
                {(
                  [
                    {
                      id: 'alphabetical',
                      value: sort === 'alphabetical' ? 'alphabetical-desc' : 'alphabetical',
                      active: sort === 'alphabetical' || sort === 'alphabetical-desc',
                      label:
                        sort === 'alphabetical-desc' ? 'Alphabetical (Z–A)' : 'Alphabetical (A–Z)',
                      icon:
                        sort === 'alphabetical-desc'
                          ? mdiSortAlphabeticalDescending
                          : mdiSortAlphabeticalAscending,
                    },
                    {
                      id: 'recent',
                      value: 'recent',
                      active: sort === 'recent',
                      label: 'Recently played',
                      icon: mdiHistory,
                    },
                    {
                      id: 'completion',
                      value: sort === 'completion' ? 'completion-asc' : 'completion',
                      active: isCompletionSort(sort),
                      label:
                        sort === 'completion-asc'
                          ? 'Completion (least complete first)'
                          : 'Completion (most complete first)',
                      icon:
                        sort === 'completion-asc'
                          ? mdiSortNumericAscending
                          : mdiSortNumericDescending,
                    },
                  ] as const
                ).map(({ id, value, active, label, icon }) => (
                  <button
                    key={id}
                    type={'button'}
                    aria-label={label}
                    title={label}
                    aria-pressed={active}
                    onClick={() => {
                      setSort(value);
                      localStorage.setItem('studio.librarySort', value);
                    }}
                  >
                    <svg aria-hidden={true} viewBox={'0 0 24 24'} width={18} height={18}>
                      <path fill={'currentColor'} d={icon} />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
            {webProgress && (
              <p className={styles.libraryNote} role={'status'}>
                Checking Steam achievements · {webProgress.checked} / {webProgress.total}
              </p>
            )}
            {online && webNotice && (
              <p className={styles.libraryNote} role={'status'}>
                {webNotice}
              </p>
            )}
            {matchingCount === 0 && (
              <p className={panelStyles.cacheNotice}>No apps match these filters.</p>
            )}
            {byCompletion ? (
              (
                [
                  ['Incomplete', byCompletion.incomplete],
                  ['Completed', byCompletion.completed],
                ] as const
              ).map(
                ([label, games]) =>
                  games.length > 0 && (
                    <section key={label} aria-label={label}>
                      <h2 className={panelStyles.sectionHeading}>
                        {label}
                        <span className={panelStyles.sectionCount}>{games.length}</span>
                      </h2>
                      <ul className={panelStyles.rows}>{games.map(renderGame)}</ul>
                    </section>
                  ),
              )
            ) : (
              <>
                {installed.length > 0 && (
                  <>
                    <h2 className={panelStyles.sectionHeading}>
                      Installed <span className={panelStyles.sectionCount}>{installed.length}</span>
                    </h2>
                    <ul className={panelStyles.rows}>
                      {installed.map((game) => renderGame({ ...game, status: installedStatus }))}
                    </ul>
                  </>
                )}
                {played.length > 0 && (
                  <>
                    <h2 className={panelStyles.sectionHeading}>
                      Previously played · not found installed{' '}
                      <span className={panelStyles.sectionCount}>{played.length}</span>
                    </h2>
                    <p className={styles.libraryNote}>
                      Steam’s local play history can include multiple accounts. Names come from
                      Steam’s offline cache when available.
                    </p>
                    <ul className={panelStyles.rows}>
                      {played.map((game) => renderGame({ ...game, status: playedStatus }))}
                    </ul>
                  </>
                )}
                {owned.length > 0 && (
                  <>
                    <h2 className={panelStyles.sectionHeading}>
                      Owned · not found locally{' '}
                      <span className={panelStyles.sectionCount}>{owned.length}</span>
                    </h2>
                    <ul className={panelStyles.rows}>
                      {owned.map((game) => renderGame({ ...game, status: ownedStatus }))}
                    </ul>
                  </>
                )}
              </>
            )}
          </section>
        )}
      </article>
    </main>
  );
};

export const Studio = () => {
  const [preferences, setPreferences] = useState<PreferencesPage>();
  useEffect(() => window.studio.onOpenPreferences(setPreferences), []);
  const [debug, setDebug] = useState(false);
  const [online, setOnline] = useState(() => localStorage.getItem('studio.online') === 'true');
  const [theme, setTheme] = useState(readTheme);
  const [artworkOnline, setArtworkOnline] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('studio.theme', theme);
  }, [theme]);
  useEffect(() => {
    localStorage.setItem('studio.online', String(online));
    let current = true;
    void window.studio
      .setOnline(online)
      .then(() => {
        if (current) setArtworkOnline(online);
      })
      .catch(() => {
        if (current) setArtworkOnline(false);
      });
    return () => {
      current = false;
    };
  }, [online]);
  const [mode, setMode] = useState<StudioMode>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(games[0]);
  const [sampleChanges, setSampleChanges] = useState<Record<string, SampleData>>({});
  const matches = games.filter((game) =>
    game.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    void window.studio
      .getMode()
      .then(setMode)
      .catch(() => {
        setFailed(true);
      });
  }, []);

  return (
    <>
      <header className={styles.header}>
        <strong>Steam Achievement Studio</strong>
        <span>{mode === 'mock' ? 'Mock mode · Sample data' : 'Local mode'}</span>
        {mode === 'local' && (
          <button
            className={styles.debugButton}
            type={'button'}
            onClick={() => {
              setDebug((current) => !current);
            }}
          >
            {debug ? 'Back to library' : 'Debug'}
          </button>
        )}
        <button
          className={styles.debugButton}
          type={'button'}
          onClick={() => {
            setPreferences('steam');
          }}
        >
          Preferences
        </button>
        <HeaderControls
          online={online}
          theme={theme}
          onOnlineChange={setOnline}
          onThemeChange={setTheme}
        />
      </header>
      {preferences && (
        <Preferences
          page={preferences}
          onPage={setPreferences}
          onClose={() => {
            setPreferences(undefined);
          }}
        />
      )}
      {failed && <p role={'alert'}>Could not connect to the desktop process.</p>}
      {!failed && mode === undefined && <p role={'status'}>Starting Studio…</p>}
      {mode === 'local' && <LocalLibrary online={online && artworkOnline} debug={debug} />}
      {mode === 'mock' && (
        <div className={styles.workspace}>
          <aside className={styles.library} aria-label={'Game library'}>
            <label htmlFor={'game-search'}>Search games</label>
            <input
              id={'game-search'}
              type={'search'}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
            {matches.map((game) => (
              <button
                key={game.name}
                aria-pressed={selected === game}
                onClick={() => {
                  setSelected(game);
                }}
              >
                {game.name}
                <AchievementCount
                  totals={{
                    unlocked: (sampleChanges[game.name] ?? game.sample).achievements.filter(
                      ({ unlocked }) => unlocked,
                    ).length,
                    total: (sampleChanges[game.name] ?? game.sample).achievements.length,
                  }}
                />
              </button>
            ))}
            {matches.length === 0 && <p>No matching games.</p>}
          </aside>
          <main className={styles.details}>
            {selected && (
              <GameDetails
                key={selected.name}
                game={selected}
                sample={sampleChanges[selected.name] ?? selected.sample}
                onApply={(sample) => {
                  setSampleChanges((previous) => ({ ...previous, [selected.name]: sample }));
                }}
              />
            )}
          </main>
        </div>
      )}
    </>
  );
};
