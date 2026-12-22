import { app, safeStorage } from 'electron';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const secureKeyStorage = async () =>
  (await safeStorage.isAsyncEncryptionAvailable()) &&
  (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');

const keyPath = () => join(app.getPath('userData'), 'steam-api-key.enc');

const readSavedKey = async () => {
  if (!(await secureKeyStorage())) return null;
  try {
    const { result: key } = await safeStorage.decryptStringAsync(await readFile(keyPath()));
    return /^[a-f0-9]{32}$/i.test(key) ? key : null;
  } catch {
    return null;
  }
};

const validKey = (value: string | undefined) => {
  const key = value?.trim();
  return key && /^[a-f0-9]{32}$/i.test(key) ? key : null;
};

export const resolveSteamApiKey = async () => {
  const saved = await readSavedKey();
  if (saved) return { key: saved, source: 'saved' as const };

  const environment = validKey(process.env.STEAM_WEB_API_KEY);
  if (environment) return { key: environment, source: 'environment' as const };

  const directories = [app.getPath('userData')];
  if (!app.isPackaged) directories.push(app.getAppPath());
  for (const directory of directories) {
    const contents = await readFile(join(directory, '.env'), 'utf8').catch(() => null);
    const key = contents && validKey(parseEnv(contents).STEAM_WEB_API_KEY);
    if (key) return { key, source: 'environment' as const };
  }
  return { key: null, source: null };
};

export const readSteamApiKey = async () => (await resolveSteamApiKey()).key;

export const setSteamApiKey = async (value: string | null) => {
  const path = keyPath();
  if (value === null) {
    await rm(path, { force: true });
    return;
  }
  const key = value.trim();
  if (!/^[a-f0-9]{32}$/i.test(key)) throw new Error('Enter a 32-character Steam Web API key.');
  if (!(await secureKeyStorage())) throw new Error('Secure credential storage is unavailable.');
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, await safeStorage.encryptStringAsync(key), { mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
};
