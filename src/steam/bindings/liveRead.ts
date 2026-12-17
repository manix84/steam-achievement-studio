import koffi from 'koffi';
import { setTimeout as delay } from 'node:timers/promises';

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

export const readLiveAchievements = async (libraryPath: string, appId: number, ids: string[]) => {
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
      const call = method(stats, 15, 'uint64', ['uint64'])(accountId);
      if (call === 0 || call === 0n) throw new Error('Steam rejected the stats request');

      stage = 'wait for matching stats response';
      const message = Buffer.alloc(24);
      const handle = Buffer.alloc(4);
      let received = false;
      let result: number | undefined;
      const deadline = performance.now() + 12_000;
      while (!received && performance.now() < deadline) {
        if (callback(pipe, message, handle) !== 0) {
          try {
            if (message.readInt32LE(0) !== user || message.readInt32LE(4) !== 1101) continue;
            const param = message.readBigUInt64LE(8);
            const size = message.readInt32LE(16);
            if (param === 0n || size < 20 || size > 64) continue;
            const callbackApp: unknown = koffi.decode(param, 0, 'uint32');
            if (callbackApp !== appId) continue;
            const packedAccount: unknown = koffi.decode(param, 12, 'uint64');
            const alignedAccount: unknown = size >= 24 ? koffi.decode(param, 16, 'uint64') : null;
            const matchesAccount = packedAccount === accountId || alignedAccount === accountId;
            if (!matchesAccount) continue;
            result = integer(koffi.decode(param, 8, 'int32'));
            received = result === 1;
          } finally {
            releaseCallback(pipe);
          }
        } else {
          await delay(20);
        }
      }
      if (!received)
        throw new Error(
          'No successful matching Steam callback' +
            (result === undefined ? '' : ' (Steam result ' + String(result) + ')'),
        );
      stage = 'read achievement states';
      const read = method(stats, 8, 'uint8', ['str', 'void *', 'void *']);
      const achievements = ids.map((id) => {
        const unlocked = Buffer.alloc(1);
        const timestamp = Buffer.alloc(4);
        if (read(id, unlocked, timestamp) !== 1) return { id, unlocked: null, unlockTime: null };
        return { id, unlocked: unlocked[0] !== 0, unlockTime: timestamp.readUInt32LE() || null };
      });
      if (readAccount() !== accountId) throw new Error('Steam account changed during read');
      return { appId, achievements };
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
