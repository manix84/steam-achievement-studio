import { mdiCogOutline, mdiMonitor, mdiWeatherNight, mdiWhiteBalanceSunny } from '@mdi/js';
import styles from './studio.module.scss';

const themes = [
  { value: 'light', label: 'Light mode', path: mdiWhiteBalanceSunny },
  { value: 'dark', label: 'Dark mode', path: mdiWeatherNight },
  { value: 'system', label: 'System mode', path: mdiMonitor },
] as const;

export type Theme = (typeof themes)[number]['value'];

export const readTheme = (): Theme => {
  const stored = localStorage.getItem('studio.theme');
  return themes.find(({ value }) => value === stored)?.value ?? 'system';
};

interface HeaderControlsProps {
  online: boolean;
  theme: Theme;
  onOnlineChange: (value: boolean) => void;
  onThemeChange: (value: Theme) => void;
  onOpenPreferences: () => void;
}

export const HeaderControls = ({
  online,
  theme,
  onOnlineChange,
  onThemeChange,
  onOpenPreferences,
}: HeaderControlsProps) => (
  <div className={styles.controls}>
    <label className={styles.network}>
      <span>{online ? 'Online' : 'Offline'}</span>
      <input
        className={styles.switch}
        type={'checkbox'}
        role={'switch'}
        aria-label={'Online access'}
        checked={online}
        onChange={(event) => {
          onOnlineChange(event.target.checked);
        }}
      />
    </label>
    <div className={styles.theme} role={'group'} aria-label={'Theme'}>
      {themes.map(({ value, label, path }) => (
        <button
          key={value}
          type={'button'}
          title={label}
          aria-label={label}
          aria-pressed={theme === value}
          onClick={() => {
            onThemeChange(value);
          }}
        >
          <svg aria-hidden={true} viewBox={'0 0 24 24'} width={18} height={18}>
            <path fill={'currentColor'} d={path} />
          </svg>
        </button>
      ))}
    </div>
    <button
      className={styles.preferencesButton}
      type={'button'}
      title={'Preferences'}
      aria-label={'Preferences'}
      aria-haspopup={'dialog'}
      onClick={onOpenPreferences}
    >
      <svg aria-hidden={true} viewBox={'0 0 24 24'} width={18} height={18}>
        <path fill={'currentColor'} d={mdiCogOutline} />
      </svg>
    </button>
  </div>
);
