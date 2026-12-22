import { BusyButton } from './BusyButton.js';
import { useEffect, useRef, useState } from 'react';
import {
  mdiBugOutline,
  mdiCheck,
  mdiClose,
  mdiTuneVariant,
  mdiCodeTags,
  mdiCogOutline,
  mdiHeartOutline,
  mdiInformationOutline,
  mdiOpenInNew,
  mdiSteam,
} from '@mdi/js';
import { SteamDiagnostics } from './SteamDiagnostics.js';
import { AppIcon } from './AppIcon.js';
import type { Theme } from './appearance.js';
import type { PreferencesLink, PreferencesPage, StudioApi } from '../../shared/studioApi.js';
import styles from './preferences.module.scss';

const Icon = ({ path }: { path: string }) => (
  <svg aria-hidden={true} viewBox={'0 0 24 24'} width={18} height={18}>
    <path fill={'currentColor'} d={path} />
  </svg>
);

const pages = [
  { id: 'general', title: 'General', description: 'Appearance', icon: mdiCogOutline },
  { id: 'steam', title: 'Steam', description: 'Account and Web API', icon: mdiSteam },
  { id: 'advanced', title: 'Advanced', description: 'Developer tools', icon: mdiTuneVariant },
  { id: 'debugging', title: 'Debugging', description: 'Steam diagnostics', icon: mdiBugOutline },
  {
    id: 'about',
    title: 'About',
    description: 'Credits, privacy and licences',
    icon: mdiInformationOutline,
  },
] as const;

export const Preferences = ({
  page,
  localMode,
  onPage,
  theme,
  onThemeChange,
  onClose,
}: {
  page: PreferencesPage;
  localMode: boolean;
  onPage: (page: PreferencesPage) => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onClose: () => void;
}) => {
  const [developerMode, setDeveloperMode] = useState(
    () => localStorage.getItem('studio.developerMode') === 'true',
  );
  const [versionClicks, setVersionClicks] = useState(0);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const activePage = page === 'debugging' && !developerMode ? 'advanced' : page;
  const clickVersion = () => {
    if (developerMode) return;
    const next = versionClicks + 1;
    setVersionClicks(next);
    if (next === 7) {
      localStorage.setItem('studio.developerMode', 'true');
      setDeveloperMode(true);
      setJustUnlocked(true);
    }
  };
  const disableDeveloperMode = () => {
    localStorage.removeItem('studio.developerMode');
    setDeveloperMode(false);
    setVersionClicks(0);
    setJustUnlocked(false);
    onPage('advanced');
  };
  const dialog = useRef<HTMLDialogElement>(null);
  const [settings, setSettings] = useState<Awaited<ReturnType<StudioApi['getPreferences']>>>();
  const [key, setKey] = useState('');
  const [keyAction, setKeyAction] = useState<'save' | 'remove'>();
  const busy = keyAction !== undefined;
  const [message, setMessage] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
    void window.studio
      .getPreferences()
      .then(setSettings)
      .catch(() => {
        setMessage('Could not load preferences.');
      });
  }, []);

  const saveKey = async (value: string | null) => {
    setKeyAction(value === null ? 'remove' : 'save');
    setMessage('');
    try {
      await window.studio.setSteamApiKey(value);
      setSettings(await window.studio.getPreferences());
      setKey('');
      setMessage(value === null ? 'Steam Web API key removed.' : 'Steam Web API key saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the Steam Web API key.');
    } finally {
      setKeyAction(undefined);
    }
  };
  const openLink = (link: PreferencesLink) => {
    void window.studio.openPreferencesLink(link).catch(() => {
      setMessage('Could not open the link.');
    });
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={'preferences-title'}
      onClose={onClose}
    >
      <header className={styles.heading}>
        <h1 id={'preferences-title'}>Preferences</h1>
        <button
          type={'button'}
          aria-label={'Close preferences'}
          onClick={() => {
            dialog.current?.close();
          }}
        >
          <Icon path={mdiClose} />
        </button>
      </header>
      <div className={styles.layout}>
        <nav className={styles.navigation} aria-label={'Preferences pages'}>
          {pages
            .filter(({ id }) => id !== 'debugging' || developerMode)
            .map(({ id, title, description, icon }) => (
              <button
                key={id}
                className={id === 'about' ? styles.aboutNav : undefined}
                type={'button'}
                aria-current={activePage === id ? 'page' : undefined}
                onClick={() => {
                  onPage(id);
                }}
              >
                <Icon path={icon} />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
              </button>
            ))}
        </nav>
        <section className={styles.content} aria-labelledby={'preferences-page-title'}>
          <header className={styles.pageHeading}>
            <h2 id={'preferences-page-title'}>
              {pages.find(({ id }) => id === activePage)?.title}
            </h2>
          </header>
          <div className={styles.scrollArea} key={activePage}>
            {activePage === 'general' ? (
              <div className={styles.card}>
                <label htmlFor={'preferences-theme'}>
                  <strong>Appearance</strong>
                </label>
                <p>Choose the colour scheme for the app and its icon.</p>
                <select
                  id={'preferences-theme'}
                  value={theme}
                  onChange={(event) => {
                    const selected = event.target.value;
                    if (selected === 'light' || selected === 'dark' || selected === 'system')
                      onThemeChange(selected);
                  }}
                >
                  <option value={'system'}>System</option>
                  <option value={'light'}>Light</option>
                  <option value={'dark'}>Dark</option>
                </select>
              </div>
            ) : activePage === 'steam' ? (
              <form
                className={styles.card}
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveKey(key);
                }}
              >
                <h3>Use the Steam account on this computer</h3>
                <p>
                  Studio uses Steam’s local library and saved achievement data by default. Online
                  mode can also look up public achievement counts.
                </p>
                <label htmlFor={'steam-web-api-key'}>
                  <strong>Steam Web API key (optional)</strong>
                </label>
                <p>
                  Add your own key for broader online sync, including owned games and achievement
                  progress. Your key takes priority over automatic access where available.
                </p>
                <p>
                  Keys saved in Preferences are stored locally in encrypted storage. Studio uses
                  your key only to read achievements, game statistics and library information from
                  Steam for the app.
                </p>
                <div className={styles.keyField} data-configured={Boolean(settings?.keySource)}>
                  {settings?.keySource && <Icon path={mdiCheck} />}
                  <input
                    id={'steam-web-api-key'}
                    type={'password'}
                    autoComplete={'off'}
                    spellCheck={false}
                    aria-describedby={'steam-key-status'}
                    value={key}
                    disabled={busy || !settings?.secureStorage}
                    placeholder={
                      settings?.keySource ? '••••••••••••••••' : 'Paste your Steam Web API key'
                    }
                    onChange={(event) => {
                      setKey(event.target.value);
                    }}
                  />
                </div>
                <p id={'steam-key-status'} role={'status'}>
                  {settings?.keySource === 'saved'
                    ? 'Key configured in Preferences.'
                    : settings?.keySource === 'environment'
                      ? 'Key configured in the environment.'
                      : settings
                        ? 'No personal key configured.'
                        : 'Checking key status…'}
                </p>
                {settings && !settings.secureStorage && (
                  <p>Secure credential storage is unavailable on this system.</p>
                )}
                <div className={styles.actions}>
                  <BusyButton
                    type={'submit'}
                    busy={keyAction === 'save'}
                    disabled={busy || !key.trim() || !settings?.secureStorage}
                  >
                    Save key
                  </BusyButton>
                  {settings?.keySource === 'saved' && (
                    <BusyButton
                      type={'button'}
                      busy={keyAction === 'remove'}
                      disabled={busy}
                      onClick={() => {
                        void saveKey(null);
                      }}
                    >
                      Remove key
                    </BusyButton>
                  )}
                  <button
                    type={'button'}
                    onClick={() => {
                      openLink('steam-key');
                    }}
                  >
                    Get an API key
                  </button>
                </div>
              </form>
            ) : activePage === 'advanced' ? (
              <div className={styles.card}>
                <h3>Developer mode</h3>
                <p>
                  {developerMode ? 'Developer mode is enabled.' : 'Developer mode is disabled.'}
                </p>
                {developerMode && (
                  <button
                    type={'button'}
                    onClick={() => {
                      onPage('debugging');
                    }}
                  >
                    Open Debugging
                  </button>
                )}
              </div>
            ) : activePage === 'debugging' ? (
              <SteamDiagnostics localMode={localMode} onDisable={disableDeveloperMode} />
            ) : (
              <>
                <div className={styles.aboutHero}>
                  <div className={styles.aboutArtwork}>
                    <AppIcon theme={theme} size={138} />
                    <button
                      className={styles.author}
                      type={'button'}
                      aria-label={'View Rob’s GitHub profile'}
                      onClick={() => {
                        openLink('author');
                      }}
                    />
                  </div>
                  <h3>Steam Achievement Studio</h3>
                  <p>A local-first desktop app for Steam achievements and statistics.</p>
                  <dl>
                    <dt>Version</dt>
                    <dd>{settings?.version ?? '—'}</dd>
                    <dt>Desktop targets</dt>
                    <dd>Windows, macOS and Linux</dd>
                    <dt>Built by</dt>
                    <dd>Rob Taylor</dd>
                    <dt>Licence</dt>
                    <dd>MIT</dd>
                  </dl>
                  <div className={styles.aboutCopy}>
                    <p>
                      Browse your Steam library, track achievement progress, and review supported
                      changes before committing them to Steam. Native editing is currently available
                      on macOS.
                    </p>
                    <p>
                      Snapshots and preferences stay on your computer. Online mode requests data
                      from Steam, and the optional Web API key is stored using your system’s secure
                      credential storage.
                    </p>
                  </div>
                  <div className={styles.actions}>
                    <button
                      className={styles.primary}
                      type={'button'}
                      onClick={() => {
                        openLink('source');
                      }}
                    >
                      <Icon path={mdiOpenInNew} /> View source
                    </button>
                    <button
                      type={'button'}
                      onClick={() => {
                        openLink('sponsor');
                      }}
                    >
                      <Icon path={mdiHeartOutline} /> Sponsor Rob
                    </button>
                  </div>
                </div>
                <section className={styles.credits}>
                  <h3>Credits &amp; licences</h3>
                  <div className={styles.credit}>
                    <Icon path={mdiSteam} />
                    <div>
                      <strong>Steam</strong>
                      <p>
                        Steam provides game metadata, artwork, achievements and stats. SAS is an
                        independent project unaffiliated with Valve.
                      </p>
                    </div>
                  </div>
                  <div className={styles.credit}>
                    <Icon path={mdiCodeTags} />
                    <div>
                      <strong>Application foundations</strong>
                      <p>
                        Built with Electron, React, TypeScript, Vite, Koffi and Material Design
                        Icons. Dependency licences are available from their respective projects.
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}
            {message && <p role={'status'}>{message}</p>}
          </div>
        </section>
      </div>
      <footer className={styles.footer}>
        <button type={'button'} onClick={clickVersion}>
          Steam Achievement Studio{settings ? ` ${settings.version}` : ''}
        </button>
        {(justUnlocked || (!developerMode && versionClicks >= 3)) && (
          <span className={styles.unlockMessage} role={'status'}>
            {justUnlocked
              ? 'Developer mode unlocked'
              : `${String(7 - versionClicks)} ${versionClicks === 6 ? 'click' : 'clicks'} remaining`}
          </span>
        )}
      </footer>
    </dialog>
  );
};
