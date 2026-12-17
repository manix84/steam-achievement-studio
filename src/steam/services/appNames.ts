import { open } from 'node:fs/promises';
import { join } from 'node:path';

// SteamAppInfo documents this version of the local app cache:
// https://github.com/xPaw/SteamAppInfo
export const readAppNames = (cache: Buffer, wanted: ReadonlySet<string>) => {
  const names = new Map<string, string>();
  if (cache.length < 20 || cache.readUInt32LE(0) !== 0x07564429) return names;
  const table = Number(cache.readBigUInt64LE(8));
  if (table < 16 || table > cache.length - 4) return names;

  const keys: string[] = [];
  const count = cache.readUInt32LE(table);
  let cursor = table + 4;
  if (count > 250_000) return names;
  for (let index = 0; index < count; index++) {
    const end = cache.indexOf(0, cursor);
    if (end < 0) return names;
    keys.push(cache.toString('utf8', cursor, end));
    cursor = end + 1;
  }

  for (let offset = 16; offset + 8 <= table;) {
    const appId = String(cache.readUInt32LE(offset));
    if (appId === '0') break;
    const start = offset + 8;
    const end = start + cache.readUInt32LE(offset + 4);
    if (end <= start || end > table) break;
    offset = end;
    if (!wanted.has(appId)) continue;
    const name = readCommonName(cache.subarray(start + 60, end), keys);
    if (name) names.set(appId, name);
  }
  return names;
};

const readCommonName = (record: Buffer, keys: readonly string[]) => {
  let cursor = 0;
  const path: string[] = [];
  while (cursor < record.length) {
    const type = record[cursor++];
    if (type === 8) {
      if (path.length === 0) return;
      path.pop();
      continue;
    }
    if (cursor + 4 > record.length) return;
    const key = keys[record.readUInt32LE(cursor)];
    cursor += 4;
    if (key === undefined) return;
    if (type === 0) {
      if (path.length >= 32) return;
      path.push(key);
    } else if (type === 1) {
      const end = record.indexOf(0, cursor);
      if (end < 0) return;
      if (path.length === 2 && path[0] === 'appinfo' && path[1] === 'common' && key === 'name') {
        return record.toString('utf8', cursor, end).trim();
      }
      cursor = end + 1;
    } else if (type === 2 || type === 3 || type === 4 || type === 6) {
      cursor += 4;
    } else if (type === 7 || type === 10) {
      cursor += 8;
    } else {
      return;
    }
  }
};

export const loadAppNames = async (installationPath: string, ids: ReadonlySet<string>) => {
  try {
    const file = await open(join(installationPath, 'appcache', 'appinfo.vdf'), 'r');
    try {
      const { size } = await file.stat();
      if (size > 64 * 1024 * 1024) return new Map<string, string>();
      const buffer = Buffer.alloc(size);
      const { bytesRead } = await file.read(buffer);
      return readAppNames(buffer.subarray(0, bytesRead), ids);
    } finally {
      await file.close();
    }
  } catch {
    // The cache is optional and may be replaced while Steam is running.
    return new Map<string, string>();
  }
};
