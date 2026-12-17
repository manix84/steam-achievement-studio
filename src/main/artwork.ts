import { app } from 'electron';
import { mkdir, open, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getPlatformSteamPaths } from '../steam/platforms/index.js';

let online = false;
let network = new AbortController();

export const setArtworkOnline = (enabled: boolean) => {
  online = enabled;
  if (!enabled) {
    network.abort();
    network = new AbortController();
  }
};

const toImage = (data: Buffer) => `data:image/jpeg;base64,${data.toString('base64')}`;

const readImage = async (path: string, logo = false): Promise<string | null> => {
  try {
    const file = await open(path, 'r');
    try {
      const stats = await file.stat();
      if (!stats.isFile() || stats.size < 3 || stats.size > 2 * 1024 * 1024) return null;
      const buffer = Buffer.alloc(stats.size);
      const { bytesRead } = await file.read(buffer);
      if (bytesRead !== stats.size) return null;
      if (logo) {
        return buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          ? `data:image/png;base64,${buffer.toString('base64')}`
          : null;
      }
      if (buffer[0] !== 255 || buffer[1] !== 216 || buffer[2] !== 255) return null;
      return toImage(buffer);
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
};

const getSteamCachedArtwork = async (appId: string, kind: 'cover' | 'hero' | 'logo') => {
  const { installations } = getPlatformSteamPaths(process.platform);
  for (const installation of installations) {
    const cache = join(installation, 'appcache', 'librarycache');
    const root = join(cache, appId);
    const folders = await readdir(root, { withFileTypes: true }).catch(() => []);
    const directories = [
      root,
      ...folders
        .filter((entry) => entry.isDirectory() && /^[a-f0-9]{40}$/i.test(entry.name))
        .map((entry) => join(root, entry.name)),
    ];
    const files = {
      logo: ['logo.png', 'library_logo.png'],
      hero: ['library_hero.jpg', 'library_hero_blur.jpg'],
      cover: ['library_header.jpg', 'header.jpg', 'library_capsule.jpg'],
    }[kind];
    const candidates = files.flatMap((name) =>
      directories.map((directory) => join(directory, name)),
    );
    candidates.push(...files.map((name) => join(cache, `${appId}_${name}`)));
    for (const candidate of candidates) {
      const artwork = await readImage(candidate, kind === 'logo');
      if (artwork) return artwork;
    }
  }
  return null;
};

export const getLogo = (appId: string) => getSteamCachedArtwork(appId, 'logo');

export const getArtwork = async (appId: string, kind: 'cover' | 'hero'): Promise<string | null> => {
  const directory = join(app.getPath('userData'), 'artwork');
  const path = join(directory, kind === 'hero' ? `${appId}_hero.jpg` : `${appId}.jpg`);
  const cached = (await readImage(path)) ?? (await getSteamCachedArtwork(appId, kind));
  if (cached) return cached;
  const filename = kind === 'hero' ? 'library_hero.jpg' : 'header.jpg';
  return downloadJpeg(
    directory,
    path,
    'https://cdn.fastly.steamstatic.com/steam/apps/' + appId + '/' + filename,
  );
};

export const getAchievementIcon = async (appId: string, filename: string) => {
  const directory = join(app.getPath('userData'), 'artwork', 'achievements', appId);
  const path = join(directory, filename);
  const cached = await readImage(path);
  if (cached) return cached;
  for (const root of getPlatformSteamPaths(process.platform).installations) {
    const stored = await readImage(join(root, 'appcache', 'librarycache', appId, filename));
    if (stored) return stored;
  }
  const asset = `${appId}/${filename}`;
  const current = await downloadJpeg(
    directory,
    path,
    `https://shared.fastly.steamstatic.com/community_assets/images/apps/${asset}`,
  );
  return (
    current ??
    downloadJpeg(
      directory,
      path,
      `https://cdn.steamstatic.com/steamcommunity/public/images/apps/${asset}`,
    )
  );
};

const downloadJpeg = async (directory: string, path: string, url: string) => {
  if (!online) return null;
  try {
    const signal = AbortSignal.any([network.signal, AbortSignal.timeout(8000)]);
    const response = await fetch(url, { signal, redirect: 'error' });
    if (
      !response.ok ||
      !response.headers.get('content-type')?.startsWith('image/jpeg') ||
      !response.body
    ) {
      await response.body?.cancel();
      return null;
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > 2 * 1024 * 1024) return null;
      chunks.push(chunk);
    }
    signal.throwIfAborted();
    const data = Buffer.concat(chunks);
    await mkdir(directory, { recursive: true });
    await writeFile(path, data);
    return toImage(data);
  } catch {
    return null;
  }
};
