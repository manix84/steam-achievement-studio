import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { getPlatformSteamPaths } from '../platforms/index.js';
import type {
  CachedAchievement,
  CachedAchievementGroup,
  CachedStat,
} from '../../shared/studioApi.js';

const iconFilename = (value: unknown) =>
  typeof value === 'string' && /^[a-f0-9]{40}\.jpg$/i.test(value) ? value : null;

type Fields = Map<string, string | number | Fields>;
const numeric = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const permissionOf = (value: unknown) =>
  value === undefined ? 0 : typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
const object = (fields: Fields | undefined, key: string) => {
  const value = fields?.get(key);
  return value instanceof Map ? value : undefined;
};
const text = (fields: Fields | undefined, key: string) => {
  const value = fields?.get(key);
  return typeof value === 'string' ? value : object(fields, key)?.get('english');
};

// UserGameStatsSchema uses binary KeyValues with inline, NUL-terminated keys.
const parseKeyValues = (data: Buffer) => {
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

  return readFields(0);
};

export const parseGameSchema = (data: Buffer, appId: string) => {
  const game = object(parseKeyValues(data), appId);
  const definitions = object(game, 'stats');
  if (!definitions) return null;
  const groups: CachedAchievementGroup[] = [];
  for (const [id, group] of object(game, 'groups') ?? []) {
    if (!(group instanceof Map)) continue;
    const name = text(group, 'name');
    if (typeof name === 'string' && name) groups.push({ id, name });
  }
  const achievements: CachedAchievement[] = [];
  const stats: CachedStat[] = [];
  const achievementBits: { group: string; bit: number }[] = [];
  for (const [index, definition] of definitions) {
    if (!(definition instanceof Map)) continue;
    const bits = object(definition, 'bits');
    if (!bits) {
      const id = definition.get('name');
      const label = text(object(definition, 'display'), 'name');
      const type = definition.get('type');
      if (typeof id === 'string' && id) {
        stats.push({
          id,
          index,
          name: typeof label === 'string' && label ? label : id,
          kind:
            type === 'INT' || type === 1
              ? 'integer'
              : type === 'FLOAT' || type === 2
                ? 'float'
                : 'unsupported',
          min: numeric(definition.get('min')),
          max: numeric(definition.get('max')),
          maxChange: numeric(definition.get('maxchange')),
          incrementOnly:
            definition.get('incrementonly') === 1 || definition.get('incrementonly') === '1',
          permission: permissionOf(definition.get('permission')),
        });
      }
      continue;
    }
    for (const [position, bit] of bits) {
      if (!(bit instanceof Map)) continue;
      const id = bit.get('name');
      if (typeof id !== 'string' || !id) continue;
      const display = object(bit, 'display');
      const name = text(display, 'name');
      const description = text(display, 'desc');
      const progress = object(bit, 'progress');
      const groupId = bit.get('groupid');
      const expression = object(progress, 'value');
      const statId = expression?.get('operand1');
      const min = numeric(progress?.get('min_val'));
      const max = numeric(progress?.get('max_val'));
      achievementBits.push({ group: index, bit: /^\d+$/.test(position) ? Number(position) : -1 });
      achievements.push({
        id,
        name: typeof name === 'string' && name ? name : id,
        description: typeof description === 'string' ? description : '',
        icon: iconFilename(display?.get('icon')),
        lockedIcon: iconFilename(display?.get('icon_gray')),
        permission: permissionOf(bit.get('permission')),
        hidden: display?.get('hidden') === 1 || display?.get('hidden') === '1',
        progress:
          expression?.get('operation') === 'statvalue' &&
          typeof statId === 'string' &&
          statId.length > 0 &&
          min !== null &&
          max !== null &&
          max > min
            ? { statId, min, max }
            : null,
        groupId:
          typeof groupId === 'string' || typeof groupId === 'number' ? String(groupId) : null,
      });
    }
  }
  const progressTargets = new Map<string, number>();
  for (const { progress } of achievements) {
    if (!progress) continue;
    progressTargets.set(
      progress.statId,
      Math.max(progressTargets.get(progress.statId) ?? -Infinity, progress.max),
    );
  }
  return {
    achievements,
    groups,
    achievementBits,
    stats: stats.map((stat) => {
      const progressTarget = progressTargets.get(stat.id);
      return progressTarget === undefined ? stat : { ...stat, progressTarget };
    }),
  };
};

export const getCachedGameSchema = async (
  appId: string,
  roots = getPlatformSteamPaths(process.platform).installations,
) => {
  for (const root of roots) {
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

export const getCachedStatValues = async (
  appId: number,
  account: bigint,
  roots = getPlatformSteamPaths(process.platform).installations,
) => {
  for (const root of roots) {
    try {
      const path = join(
        root,
        'appcache',
        'stats',
        `UserGameStats_${String(account & 0xffffffffn)}_${String(appId)}.bin`,
      );
      const file = await open(path, 'r');
      try {
        const { size } = await file.stat();
        if (size > 2 * 1024 * 1024) continue;
        const data = Buffer.alloc(size);
        const { bytesRead } = await file.read(data);
        const cache = object(parseKeyValues(data.subarray(0, bytesRead)), 'cache');
        if (cache) return cache;
      } finally {
        await file.close();
      }
    } catch {
      // Steam may not have cached values for this account and game yet.
    }
  }
  return undefined;
};

export const getCachedStatValue = (cache: Fields | undefined, stat: CachedStat) => {
  const value = numeric(object(cache, stat.index)?.get('data'));
  if (value === null || stat.kind === 'unsupported') return null;
  if (stat.kind === 'integer') return value;
  const buffer = Buffer.alloc(4);
  buffer.writeInt32LE(value);
  return numeric(buffer.readFloatLE());
};

export const countCachedAchievements = (cache: Fields, bits: { group: string; bit: number }[]) => {
  let unlocked = 0;
  for (const { group, bit } of bits) {
    const mask = object(cache, group)?.get('data');
    if (typeof mask !== 'number' || !Number.isInteger(mask) || bit < 0 || bit > 31) return null;
    if (((mask >>> bit) & 1) !== 0) unlocked++;
  }
  return { unlocked, total: bits.length };
};
