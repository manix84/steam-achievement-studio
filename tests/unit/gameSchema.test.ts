import { describe, expect, it } from 'vitest';
import { parseGameSchema } from '../../src/steam/services/gameSchema.js';

interface Fields {
  [key: string]: string | number | Fields;
}

const cString = (value: string) => Buffer.from(value + '\0');
const keyValues = (fields: Fields): Buffer =>
  Buffer.concat([
    ...Object.entries(fields).map(([key, value]) => {
      if (typeof value === 'string')
        return Buffer.concat([Buffer.from([1]), cString(key), cString(value)]);
      if (typeof value === 'number') {
        const number = Buffer.alloc(4);
        number.writeInt32LE(value);
        return Buffer.concat([Buffer.from([2]), cString(key), number]);
      }
      return Buffer.concat([Buffer.from([0]), cString(key), keyValues(value)]);
    }),
    Buffer.from([8]),
  ]);

describe('cached Steam game schema', () => {
  it('reads named achievement groups and keeps ungrouped achievements in the base game', () => {
    const data = keyValues({
      '3601800': {
        stats: {
          '0': {
            bits: {
              '0': { name: 'ACH_BASE', display: { name: { english: 'Base achievement' } } },
              '1': {
                name: 'ACH_SIGNAL',
                groupid: 1,
                display: { name: { english: 'Signal achievement' } },
              },
            },
          },
        },
        groups: { '1': { name: { english: 'The Lost Signal' } } },
      },
    });

    const schema = parseGameSchema(data, '3601800');

    expect(schema?.groups).toEqual([{ id: '1', name: 'The Lost Signal' }]);
    expect(schema?.achievements.map(({ id, groupId }) => ({ id, groupId }))).toEqual([
      { id: 'ACH_BASE', groupId: null },
      { id: 'ACH_SIGNAL', groupId: '1' },
    ]);
  });
});
