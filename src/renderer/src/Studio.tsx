import { useCallback, useEffect, useState } from 'react';
import { mdiHistory, mdiSortAlphabeticalAscending } from '@mdi/js';
import type { StudioApi, StudioMode } from '../../shared/studioApi.js';
import type { SteamDiagnostic } from '../../shared/schemas/steamProtocol.js';
import styles from './studio.module.scss';
import { HeaderControls, readTheme } from './appearance.js';
import { GameRow } from './GameRow.js';
import { GameDetails, type SampleData } from './GameDetails.js';
import { compareGames, type LibrarySort } from './librarySort.js';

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
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'installed' | 'played'>(() => {
    const saved = localStorage.getItem('studio.libraryFilter');
    return saved === 'installed' || saved === 'played' ? saved : 'all';
  });
  const [sort, setSort] = useState<LibrarySort>(() =>
    localStorage.getItem('studio.librarySort') === 'recent' ? 'recent' : 'alphabetical',
  );
  const [report, setReport] = useState<SteamDiagnostic>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const query = search.trim().toLowerCase();
  const matches = ({ appId, name }: { appId: string; name: string | null }) =>
    appId.includes(query) || (name?.toLowerCase().includes(query) ?? false);
  const installed =
    filter === 'played'
      ? []
      : (report?.installedLibrary?.games.filter(matches).sort((a, b) => compareGames(a, b, sort)) ??
        []);
  const played =
    filter === 'installed'
      ? []
      : (report?.installedLibrary?.previouslyPlayed
          .filter(matches)
          .sort((a, b) => compareGames(a, b, sort)) ?? []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setReport(await window.studio.getDiagnostics());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const refreshButton = (label: string) => (
    <button
      type={'button'}
      disabled={loading}
      onClick={() => {
        void refresh();
      }}
    >
      {label}
    </button>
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
      <h1>Steam library</h1>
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
      {report?.installationPath && report.installedLibrary && (
        <section>
          <label htmlFor={'installed-search'}>Search by name or App ID</label>{' '}
          <input
            id={'installed-search'}
            type={'search'}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />{' '}
          <label htmlFor={'library-filter'}>Show</label>{' '}
          <select
            id={'library-filter'}
            value={filter}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'all' || value === 'installed' || value === 'played') {
                setFilter(value);
                localStorage.setItem('studio.libraryFilter', value);
              }
            }}
          >
            <option value={'all'}>All local entries</option>
            <option value={'installed'}>Installed</option>
            <option value={'played'}>Previously played, not found installed</option>
          </select>
          <div className={styles.libraryListToolbar}>
            <p role={'status'}>{installed.length + played.length} matching apps</p>
            <div className={styles.theme} role={'group'} aria-label={'Sort games'}>
              {(
                [
                  {
                    value: 'alphabetical',
                    label: 'Alphabetical',
                    icon: mdiSortAlphabeticalAscending,
                  },
                  { value: 'recent', label: 'Recently played', icon: mdiHistory },
                ] as const
              ).map(({ value, label, icon }) => (
                <button
                  key={value}
                  type={'button'}
                  aria-label={label}
                  title={label}
                  aria-pressed={sort === value}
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
          {installed.length + played.length === 0 && <p>No apps match these filters.</p>}
          {installed.length > 0 && (
            <>
              <h3>Installed ({installed.length})</h3>
              <ul>
                {installed.map(({ appId, name }) => (
                  <GameRow
                    key={appId}
                    appId={appId}
                    name={name}
                    online={online}
                    onSelect={(artwork) => {
                      setSelected({ appId, name, artwork, status: 'Installed' });
                    }}
                  />
                ))}
              </ul>
            </>
          )}
          {played.length > 0 && (
            <>
              <h3>Previously played · not found installed ({played.length})</h3>
              <p>
                Steam’s local play history can include multiple accounts. Names come from Steam’s
                offline cache when available.
              </p>
              <ul>
                {played.map(({ appId, name }) => (
                  <GameRow
                    key={appId}
                    appId={appId}
                    name={name}
                    online={online}
                    onSelect={(artwork) => {
                      setSelected({
                        appId,
                        name: name ?? 'Unknown Steam app',
                        artwork,
                        status: 'Previously played',
                      });
                    }}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </main>
  );
};

export const Studio = () => {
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
        <HeaderControls
          online={online}
          theme={theme}
          onOnlineChange={setOnline}
          onThemeChange={setTheme}
        />
      </header>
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
