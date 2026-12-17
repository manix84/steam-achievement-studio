import { describe, expect, it } from 'vitest';
import { readAppNames } from '../../src/steam/services/appNames.js';

const uint32 = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};

describe('offline Steam app names', () => {
  it('reads a requested title from the version 41 common metadata', () => {
    const record = Buffer.concat([
      Buffer.alloc(60),
      Buffer.from([0]),
      uint32(0),
      Buffer.from([0]),
      uint32(1),
      Buffer.from([1]),
      uint32(2),
      Buffer.from('Example Game\0'),
      Buffer.from([8, 8, 8]),
    ]);
    const header = Buffer.alloc(16);
    header.writeUInt32LE(0x07564429);
    header.writeBigUInt64LE(BigInt(header.length + 8 + record.length + 4), 8);
    const cache = Buffer.concat([
      header,
      uint32(42),
      uint32(record.length),
      record,
      uint32(0),
      uint32(3),
      Buffer.from('appinfo\0common\0name\0'),
    ]);
    expect(readAppNames(cache, new Set(['42']))).toEqual(new Map([['42', 'Example Game']]));
    expect(readAppNames(cache, new Set(['43'])).size).toBe(0);
    expect(readAppNames(cache.subarray(0, 20), new Set(['42'])).size).toBe(0);
  });
});
