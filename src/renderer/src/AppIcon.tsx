import darkAppIcon from '../../main/assets/app-icon.png';
import lightAppIcon from '../../main/assets/app-icon-light.png';
import type { Theme } from './appearance.js';

export const AppIcon = ({ theme, size }: { theme: Theme; size: number }) => (
  <picture>
    {theme === 'system' && <source media={'(prefers-color-scheme: light)'} srcSet={lightAppIcon} />}
    <img src={theme === 'light' ? lightAppIcon : darkAppIcon} alt={''} width={size} height={size} />
  </picture>
);
