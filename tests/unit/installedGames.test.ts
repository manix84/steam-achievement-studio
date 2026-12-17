import { describe, expect, it } from 'vitest';
import { parseSteamFile } from '../../src/steam/services/installedGames.js';

describe('Steam manifest parsing', () => {
  it('separates top-level values from nested metadata', () => {
    const manifest = parseSteamFile(
      '"AppState" { "appid" "42" "name" "Game {name}" "metadata" { "name" "Other" } }',
    );
    expect(manifest.get('appstate')).toEqual(
      new Map<string, unknown>([
        ['appid', '42'],
        ['name', 'Game {name}'],
        ['metadata', new Map([['name', 'Other']])],
      ]),
    );
  });

  it('rejects truncated objects', () => {
    expect(() => parseSteamFile('"AppState" {')).toThrow('Unclosed');
  });
});
