import { open, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { loadAppNames } from './appNames.js';

// Steam's generated files use quoted strings and brace-delimited objects.
type KeyValues = Map<string, string | KeyValues>;

export const parseSteamFile = (source: string): KeyValues => {
  const tokens = source.matchAll(/\s+|\/\/[^\r\n]*|"((?:\\.|[^"\\])*)"|[{}]|(.)/gs);
  const next = () => {
    for (const match of tokens) {
      if (match[2] !== undefined) throw new Error('Invalid Steam file token');
      if (match[1] !== undefined) {
        return { value: match[1].replace(/\\(["\\])/g, '$1'), quoted: true };
      }
      if (match[0] === '{' || match[0] === '}') return { value: match[0], quoted: false };
    }
  };
  const readObject = (depth: number): KeyValues => {
    if (depth > 16) throw new Error('Steam file exceeds nesting limit');
    const fields: KeyValues = new Map();
    for (let key = next(); key; key = next()) {
      if (!key.quoted && key.value === '}' && depth > 0) return fields;
      if (!key.quoted) throw new Error('Expected Steam file key');
      const value = next();
      if (!value || (!value.quoted && value.value !== '{'))
        throw new Error('Expected Steam file value');
      fields.set(key.value.toLowerCase(), value.quoted ? value.value : readObject(depth + 1));
    }
    if (depth > 0) throw new Error('Unclosed Steam file object');
    return fields;
  };
  return readObject(0);
};

export const readSteamFile = async (path: string) => {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    if (size > 2 * 1024 * 1024) throw new Error('Steam file exceeds size limit');
    const buffer = Buffer.alloc(size);
    const { bytesRead } = await file.read(buffer);
    return parseSteamFile(buffer.toString('utf8', 0, bytesRead));
  } finally {
    await file.close();
  }
};

const getObject = (file: KeyValues | undefined, key: string): KeyValues | undefined => {
  const value = file?.get(key);
  return value instanceof Map ? value : undefined;
};

export const getPlayedApps = (file: KeyValues): Map<string, number> => {
  const path = ['userlocalconfigstore', 'software', 'valve', 'steam', 'apps'];
  const apps = path.reduce<KeyValues | undefined>(getObject, file);
  const played = new Map<string, number>();
  const positiveInteger = (value: unknown) => {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return 0;
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : 0;
  };
  for (const appId of apps?.keys() ?? []) {
    if (!/^[1-9]\d{0,9}$/.test(appId)) continue;
    const app = getObject(apps, appId);
    const lastPlayed = positiveInteger(app?.get('lastplayed'));
    if (lastPlayed || positiveInteger(app?.get('playtime'))) played.set(appId, lastPlayed);
  }
  return played;
};

const readPlayedApps = async (installationPath: string) => {
  const userdata = join(installationPath, 'userdata');
  const timestamps = new Map<string, number>();
  let skipped = 0;
  try {
    const accounts = await readdir(userdata, { withFileTypes: true });
    for (const account of accounts) {
      if (!account.isDirectory() || !/^\d+$/.test(account.name)) continue;
      try {
        const file = await readSteamFile(join(userdata, account.name, 'config', 'localconfig.vdf'));
        for (const [appId, lastPlayed] of getPlayedApps(file)) {
          timestamps.set(appId, Math.max(lastPlayed, timestamps.get(appId) ?? 0));
        }
      } catch {
        skipped++;
      }
    }
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) skipped++;
  }
  return { timestamps, skipped };
};

export const discoverInstalledGames = async (installationPath: string | null) => {
  const games = new Map<string, { appId: string; name: string }>();
  let skipped = 0;
  if (installationPath === null) return { games: [], previouslyPlayed: [], skipped };
  const roots = [installationPath];
  try {
    const config = await readSteamFile(join(installationPath, 'steamapps', 'libraryfolders.vdf'));
    const folders = config.get('libraryfolders');
    if (!(folders instanceof Map)) throw new Error('Missing Steam library configuration');
    for (const [key, entry] of folders) {
      if (!/^\d+$/.test(key)) continue;
      const path = typeof entry === 'string' ? entry : entry.get('path');
      if (typeof path === 'string' && isAbsolute(path)) roots.push(path);
    }
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) skipped++;
  }
  const seen = new Set<string>();
  for (const root of new Set(roots)) {
    try {
      const steamapps = await realpath(join(root, 'steamapps'));
      if (seen.has(steamapps)) continue;
      seen.add(steamapps);
      const entries = await readdir(steamapps, { withFileTypes: true });
      for (const entry of entries) {
        const appId = /^appmanifest_([1-9]\d{0,9})\.acf$/i.exec(entry.name)?.[1];
        if (!entry.isFile() || !appId || games.has(appId)) continue;
        try {
          const manifest = await readSteamFile(join(steamapps, entry.name));
          const state = manifest.get('appstate');
          const name = state instanceof Map ? state.get('name') : undefined;
          if (
            !(state instanceof Map) ||
            state.get('appid') !== appId ||
            typeof name !== 'string' ||
            !name.trim()
          ) {
            throw new Error('Invalid installed game manifest');
          }
          games.set(appId, { appId, name: name.trim() });
        } catch {
          skipped++;
        }
      }
    } catch {
      skipped++;
    }
  }
  const played = await readPlayedApps(installationPath);
  const uninstalledIds = new Set(
    [...played.timestamps.keys()].filter((appId) => !games.has(appId)),
  );
  const names = await loadAppNames(installationPath, uninstalledIds);
  return {
    games: [...games.values()].map((game) => ({
      ...game,
      lastPlayed: played.timestamps.get(game.appId) || null,
    })),
    previouslyPlayed: [...uninstalledIds].map((appId) => ({
      appId,
      name: names.get(appId) ?? null,
      lastPlayed: played.timestamps.get(appId) || null,
    })),
    skipped: skipped + played.skipped,
  };
};
