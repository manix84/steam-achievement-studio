import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { getPlatformSteamPaths } from '../platforms/index.js';
import type { CachedAchievement } from '../../shared/studioApi.js';

const iconFilename = (value: unknown) =>
  typeof value === 'string' && /^[a-f0-9]{40}\.jpg$/i.test(value) ? value : null;

type Fields = Map<string, string | number | Fields>;
const object = (fields: Fields | undefined, key: string) => {
  const value = fields?.get(key);
  return value instanceof Map ? value : undefined;
};
const text = (fields: Fields | undefined, key: string) => {
  const value = fields?.get(key);
  return typeof value === 'string' ? value : object(fields, key)?.get('english');
};

// UserGameStatsSchema uses binary KeyValues with inline, NUL-terminated keys.
export const parseGameSchema = (data: Buffer, appId: string) => {
  let position = 0;
  const readString = () => {
    const end = data.indexOf(0, position);
    if (end < 0) throw new Error('Unterminated schema string');
    const value = data.toString('utf8', position, end);
    position = end + 1;
    return value;
  };
  const readFields = (depth: number): Fields => {
    if (depth > 16) throw new Error('Schema nesting limit');
    const fields: Fields = new Map();
    while (position < data.length) {
      const type = data[position++];
      if (type === 8) return fields;
      const key = readString().toLowerCase();
      if (type === 0) fields.set(key, readFields(depth + 1));
      else if (type === 1) fields.set(key, readString());
      else if (type === 2 || type === 3 || type === 4 || type === 6) {
        fields.set(key, type === 3 ? data.readFloatLE(position) : data.readInt32LE(position));
        position += 4;
      } else if (type === 7 || type === 10) {
        position += 8;
      } else {
        throw new Error('Unsupported schema field');
      }
    }
    throw new Error('Truncated schema');
  };

  const definitions = object(object(readFields(0), appId), 'stats');
  if (!definitions) return null;
  const achievements: CachedAchievement[] = [];
  const stats: { id: string; name: string }[] = [];
  for (const definition of definitions.values()) {
    if (!(definition instanceof Map)) continue;
    const bits = object(definition, 'bits');
    if (!bits) {
      const id = definition.get('name');
      const label = text(object(definition, 'display'), 'name');
      if (typeof id === 'string' && id)
        stats.push({ id, name: typeof label === 'string' && label ? label : id });
      continue;
    }
    for (const bit of bits.values()) {
      if (!(bit instanceof Map)) continue;
      const id = bit.get('name');
      if (typeof id !== 'string' || !id) continue;
      const display = object(bit, 'display');
      const name = text(display, 'name');
      const description = text(display, 'desc');
      achievements.push({
        id,
        name: typeof name === 'string' && name ? name : id,
        description: typeof description === 'string' ? description : '',
        icon: iconFilename(display?.get('icon')),
        lockedIcon: iconFilename(display?.get('icon_gray')),
      });
    }
  }
  return { achievements, stats };
};

export const getCachedGameSchema = async (appId: string) => {
  for (const root of getPlatformSteamPaths(process.platform).installations) {
    try {
      const file = await open(
        join(root, 'appcache', 'stats', `UserGameStatsSchema_${appId}.bin`),
        'r',
      );
      try {
        const { size } = await file.stat();
        if (size > 2 * 1024 * 1024) continue;
        const buffer = Buffer.alloc(size);
        const { bytesRead } = await file.read(buffer);
        const schema = parseGameSchema(buffer.subarray(0, bytesRead), appId);
        if (schema) return schema;
      } finally {
        await file.close();
      }
    } catch {
      // Steam may not have cached this schema, or may be updating it.
    }
  }
  return null;
};
