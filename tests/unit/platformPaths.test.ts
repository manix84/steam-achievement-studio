import { describe, expect, it } from 'vitest';

import { getLinuxSteamPaths } from '../../src/steam/platforms/linux.js';
import { getMacosSteamPaths } from '../../src/steam/platforms/macos.js';
import { getWindowsSteamPaths } from '../../src/steam/platforms/windows.js';

describe('Steam platform paths', () => {
  it('includes native, Flatpak and Snap Linux installations', () => {
    const paths = getLinuxSteamPaths({ HOME: '/home/tester' });
    expect(paths.installations).toContain('/home/tester/.local/share/Steam');
    expect(paths.installations).toContain(
      '/home/tester/.var/app/com.valvesoftware.Steam/data/Steam',
    );
    expect(paths.installations).toContain('/home/tester/snap/steam/common/.local/share/Steam');
  });

  it('uses both Windows programme file locations when available', () => {
    const paths = getWindowsSteamPaths({
      'ProgramFiles(x86)': 'C:\\Program Files (x86)',
      ProgramFiles: 'C:\\Program Files',
    });
    expect(paths.installations).toHaveLength(2);
  });

  it('finds the macOS user installation', () => {
    expect(getMacosSteamPaths({ HOME: '/Users/tester' }).installations).toEqual([
      '/Users/tester/Library/Application Support/Steam',
    ]);
  });
});
