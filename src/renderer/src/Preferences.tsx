import { BusyButton } from './BusyButton.js';
import { useEffect, useRef, useState } from 'react';
import { mdiClose, mdiInformationOutline, mdiSteam } from '@mdi/js';
import type { PreferencesLink, PreferencesPage, StudioApi } from '../../shared/studioApi.js';
import styles from './preferences.module.scss';

const Icon = ({ path }: { path: string }) => (
  <svg aria-hidden={true} viewBox={'0 0 24 24'} width={18} height={18}>
    <path fill={'currentColor'} d={path} />
  </svg>
);

export const Preferences = ({
  page,
  onPage,
  onClose,
}: {
  page: PreferencesPage;
  onPage: (page: PreferencesPage) => void;
  onClose: () => void;
}) => {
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
        <button type={'button'} aria-label={'Close preferences'} onClick={onClose}>
          <Icon path={mdiClose} />
        </button>
      </header>
      <div className={styles.layout}>
        <nav aria-label={'Preferences pages'}>
          <button
            type={'button'}
            aria-current={page === 'steam' ? 'page' : undefined}
            onClick={() => {
              onPage('steam');
            }}
          >
            <Icon path={mdiSteam} /> Steam
          </button>
          <button
            type={'button'}
            aria-current={page === 'about' ? 'page' : undefined}
            onClick={() => {
              onPage('about');
            }}
          >
            <Icon path={mdiInformationOutline} /> About
          </button>
        </nav>
        <section className={styles.content}>
          {page === 'steam' ? (
            <>
              <h2>Steam</h2>
              <form
                className={styles.card}
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveKey(key);
                }}
              >
                <label htmlFor={'steam-web-api-key'}>
                  <strong>Steam Web API key</strong>
                </label>
                <p>
                  Optional. Online mode uses it to look up missing achievement counts through
                  Valve’s Web API.
                </p>
                <input
                  id={'steam-web-api-key'}
                  type={'password'}
                  autoComplete={'off'}
                  spellCheck={false}
                  value={key}
                  disabled={busy || !settings?.secureStorage}
                  placeholder={
                    settings?.hasKey
                      ? 'Key saved · Enter a replacement'
                      : 'Paste your Steam Web API key'
                  }
                  onChange={(event) => {
                    setKey(event.target.value);
                  }}
                />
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
                  {settings?.hasKey && (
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
            </>
          ) : (
            <>
              <h2>About</h2>
              <div className={styles.card}>
                <button
                  className={styles.author}
                  type={'button'}
                  aria-label={'View Rob’s GitHub profile'}
                  onClick={() => {
                    openLink('author');
                  }}
                />
                <h3>Steam Achievement Studio</h3>
                <p>
                  Browse Steam achievements and stats, and review pending edits before committing
                  them.
                </p>
                <dl>
                  <div>
                    <dt>Version</dt>
                    <dd>{settings?.version ?? '—'}</dd>
                  </div>
                  <div>
                    <dt>Built by</dt>
                    <dd>Rob</dd>
                  </div>
                  <div>
                    <dt>Privacy</dt>
                    <dd>Local snapshots, optional Steam requests</dd>
                  </div>
                </dl>
                <div className={styles.actions}>
                  <button
                    type={'button'}
                    onClick={() => {
                      openLink('source');
                    }}
                  >
                    View source
                  </button>
                  <button
                    type={'button'}
                    onClick={() => {
                      openLink('sponsor');
                    }}
                  >
                    Sponsor Rob
                  </button>
                </div>
              </div>
            </>
          )}
          {message && <p role={'status'}>{message}</p>}
        </section>
      </div>
    </dialog>
  );
};
