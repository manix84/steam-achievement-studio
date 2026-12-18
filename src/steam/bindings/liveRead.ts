import { canSetStat } from '../../shared/statBounds.js';
import koffi from 'koffi';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AchievementWrite } from '../../shared/schemas/steamProtocol.js';
import { getCachedStatValues, getCachedStatValue } from '../services/gameSchema.js';
import type { CachedStat } from '../../shared/studioApi.js';

const pointer = (value: unknown): bigint => {
  if (typeof value !== 'bigint' || value === 0n)
    throw new Error('Steam returned a null interface pointer');
  return value;
};

const integer = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value))
    throw new Error('Unexpected Steam integer');
  return value;
};

// macOS x64/arm64 signatures for these exact interface versions. Never probe
// unknown slots or run this inside Electron main.
const method = (instance: bigint, slot: number, result: string, args: string[]) => {
  const table = pointer(koffi.decode(instance, 'void *'));
  const address = pointer(koffi.decode(table, slot * 8, 'void *'));
  const signature = koffi.proto(result, ['void *', ...args]);
  return (...values: (string | number | bigint | Buffer)[]): unknown =>
    koffi.call(address, signature, instance, ...values);
};

export const readLiveAchievements = async (
  libraryPath: string,
  appId: number,
  ids: string[],
  definitions: CachedStat[],
  pilot?: { change: AchievementWrite; backupDirectory: string },
) => {
  if (process.platform !== 'darwin' || !['arm64', 'x64'].includes(process.arch)) {
    throw new Error('The read-only native probe is currently macOS-only');
  }
  process.env.SteamAppId = String(appId);
  const library = koffi.load(libraryPath);
  let stage = 'create interface';
  try {
    const create = library.func('void *CreateInterface(const char *, void *)');
    const client = pointer(create('SteamClient018', null));
    stage = 'create pipe';
    const pipe = integer(method(client, 0, 'int32', [])());
    if (pipe <= 0) throw new Error('No Steam pipe. Check that Steam is running.');
    let user = 0;
    try {
      stage = 'connect user';
      user = integer(method(client, 2, 'int32', ['int32'])(pipe));
      if (user <= 0) throw new Error('No signed-in Steam user');
      stage = 'verify game context';
      const utils = pointer(method(client, 9, 'void *', ['int32', 'str'])(pipe, 'SteamUtils005'));
      const contextApp = integer(method(utils, 9, 'uint32', [])());
      if (contextApp !== appId) throw new Error('Steam did not confirm the requested App ID');
      stage = 'verify account';
      const userInterface = pointer(
        method(client, 5, 'void *', ['int32', 'int32', 'str'])(user, pipe, 'SteamUser012'),
      );
      const getSteamId = method(userInterface, 2, 'uint64', ['void *']);
      const readAccount = () => {
        const account = Buffer.alloc(8);
        const returned = getSteamId(account);
        const id = account.readBigUInt64LE() || (typeof returned === 'bigint' ? returned : 0n);
        if (id >> 32n !== 0x01100001n || (id & 0xffffffffn) === 0n) {
          throw new Error('Steam did not return a valid individual account ID');
        }
        return id;
      };
      const accountId = readAccount();
      const accountBinding = createHash('sha256').update(String(accountId)).digest('hex');
      if (pilot && pilot.change.accountBinding !== accountBinding) {
        throw new Error('Steam account changed since the achievement was read');
      }
      stage = 'request stats';
      const stats = pointer(
        method(client, 13, 'void *', ['int32', 'int32', 'str'])(
          user,
          pipe,
          'STEAMUSERSTATS_INTERFACE_VERSION013',
        ),
      );
      const callback = library.func('uint8 Steam_BGetCallback(int32, void *, void *)');
      const releaseCallback = library.func('uint8 Steam_FreeLastCallback(int32)');
      const message = Buffer.alloc(24);
      const handle = Buffer.alloc(4);
      const waitFor = async (callbackId: number, timeout: number, matchAccount: boolean) => {
        let result: number | undefined;
        const deadline = performance.now() + timeout;
        while (performance.now() < deadline) {
          if (callback(pipe, message, handle) !== 0) {
            try {
              if (message.readInt32LE(0) !== user || message.readInt32LE(4) !== callbackId)
                continue;
              const param = message.readBigUInt64LE(8);
              const size = message.readInt32LE(16);
              if (param === 0n || size < (matchAccount ? 20 : 12) || size > 64) continue;
              const callbackApp: unknown = koffi.decode(param, 0, 'uint32');
              if (callbackApp !== appId) continue;
              if (matchAccount) {
                const packedAccount: unknown = koffi.decode(param, 12, 'uint64');
                const alignedAccount: unknown =
                  size >= 24 ? koffi.decode(param, 16, 'uint64') : null;
                if (packedAccount !== accountId && alignedAccount !== accountId) continue;
              }
              result = integer(koffi.decode(param, 8, 'int32'));
              if (result === 1) return;
              if (!matchAccount) break;
            } finally {
              releaseCallback(pipe);
            }
          } else {
            await delay(20);
          }
        }
        throw new Error(
          'No successful matching Steam callback' +
            (result === undefined ? '' : ' (Steam result ' + String(result) + ')'),
        );
      };
      const requestStats = async () => {
        const call = method(stats, 15, 'uint64', ['uint64'])(accountId);
        if (call === 0 || call === 0n) throw new Error('Steam rejected the stats request');
        await waitFor(1101, 12_000, true);
      };
      stage = 'wait for matching stats response';
      await requestStats();
      stage = 'read achievement states';
      const read = method(stats, 8, 'uint8', ['str', 'void *', 'void *']);
      const readStates = () =>
        ids.map((id) => {
          const unlocked = Buffer.alloc(1);
          const timestamp = Buffer.alloc(4);
          if (read(id, unlocked, timestamp) !== 1) return { id, unlocked: null, unlockTime: null };
          return { id, unlocked: unlocked[0] !== 0, unlockTime: timestamp.readUInt32LE() || null };
        });
      if (readAccount() !== accountId) throw new Error('Steam account changed during read');
      const achievements = readStates();
      const readStats = async () => {
        const cache = definitions.length ? await getCachedStatValues(appId, accountId) : undefined;
        const readInteger = method(stats, 1, 'uint8', ['str', 'void *']);
        const readFloat = method(stats, 0, 'uint8', ['str', 'void *']);
        return definitions.map((definition) => {
          const { id, kind } = definition;
          const output = Buffer.alloc(4);
          if (kind === 'unsupported') return { id, value: null };
          const success = (kind === 'integer' ? readInteger : readFloat)(id, output);
          const value = kind === 'integer' ? output.readInt32LE() : output.readFloatLE();
          return {
            id,
            value:
              success === 1 && Number.isFinite(value)
                ? value
                : getCachedStatValue(cache, definition),
          };
        });
      };
      if (!pilot) return { appId, accountBinding, achievements, stats: await readStats() };

      const { change, backupDirectory } = pilot;
      stage = 'validate Steam changes';
      const baseline = new Map(achievements.map(({ id, unlocked }) => [id, unlocked]));
      if (
        Number(change.appId) !== appId ||
        change.changes.some(({ id, original }) => baseline.get(id) !== original)
      ) {
        throw new Error('The game or original state differs from the confirmed changes');
      }
      const beforeStats = await readStats();
      const values = new Map(beforeStats.map(({ id, value }) => [id, value]));
      const statChanges = (change.statChanges ?? []).map((item) => {
        const definition = definitions.find(({ id }) => id === item.id);
        if (
          !definition ||
          values.get(item.id) !== item.original ||
          !canSetStat(definition, item.original, item.desired)
        )
          throw new Error('A statistic changed or falls outside its write limits');
        return { ...item, kind: definition.kind };
      });
      const apps = pointer(
        method(client, 15, 'void *', ['int32', 'int32', 'str'])(
          user,
          pipe,
          'STEAMAPPS_INTERFACE_VERSION008',
        ),
      );
      if (method(apps, 6, 'uint8', ['uint32'])(appId) !== 1)
        throw new Error('Steam did not confirm access to this app');
      stage = 'save pre-write backup';
      await mkdir(backupDirectory, { recursive: true, mode: 0o700 });
      await writeFile(
        join(backupDirectory, `${String(appId)}-${randomUUID()}.json`),
        JSON.stringify(
          {
            version: 3,
            appId,
            accountBinding,
            createdAt: new Date().toISOString(),
            achievements,
            stats: beforeStats,
            requested: change,
          },
          null,
          2,
        ),
        { flag: 'wx', mode: 0o600 },
      );
      if (readAccount() !== accountId || method(utils, 9, 'uint32', [])() !== appId) {
        throw new Error('Steam context changed before the write');
      }
      stage = 'write outcome unverified; refresh before trying again';
      for (const item of change.changes) {
        const set = method(stats, item.desired ? 6 : 7, 'uint8', ['str']);
        if (set(item.id) !== 1)
          throw new Error('Steam rejected a staged change. Store was not requested.');
      }
      for (const item of statChanges) {
        const integer = item.kind === 'integer';
        const set = method(stats, integer ? 3 : 2, 'uint8', ['str', integer ? 'int32' : 'float']);
        if (set(item.id, item.desired) !== 1)
          throw new Error('Steam rejected a staged statistic. Store was not requested.');
      }
      if (method(stats, 9, 'uint8', [])() !== 1)
        throw new Error('Steam rejected the store request');
      await waitFor(1102, 6_000, false);
      await requestStats();
      const verified = readStates();
      const states = new Map(verified.map(({ id, unlocked }) => [id, unlocked]));
      if (
        readAccount() !== accountId ||
        change.changes.some(({ id, desired }) => states.get(id) !== desired)
      ) {
        throw new Error('Steam did not confirm the requested achievement state');
      }
      const verifiedStats = await readStats();
      const verifiedValues = new Map(verifiedStats.map(({ id, value }) => [id, value]));
      if (
        statChanges.some(
          ({ id, desired, kind }) =>
            verifiedValues.get(id) !== (kind === 'float' ? Math.fround(desired) : desired),
        )
      )
        throw new Error('Steam did not confirm the requested statistic values');
      return { appId, accountBinding, achievements: verified, stats: verifiedStats };
    } finally {
      if (user > 0) method(client, 4, 'void', ['int32', 'int32'])(pipe, user);
      method(client, 1, 'uint8', ['int32'])(pipe);
    }
  } catch (error: unknown) {
    throw new Error(
      stage + ': ' + (error instanceof Error ? error.message : 'Unexpected failure'),
      { cause: error },
    );
  }
};
