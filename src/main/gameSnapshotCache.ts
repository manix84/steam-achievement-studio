import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { achievementTotals } from '../shared/achievementTotals.js';
import {
  liveAchievementReportSchema,
  type LiveAchievementReport,
} from '../shared/schemas/steamProtocol.js';
import type { CachedAchievementCounts } from '../shared/studioApi.js';

export const saveGameSnapshot = async (root: string, snapshot: LiveAchievementReport) => {
  const directory = join(root, snapshot.accountBinding);
  const temporary = join(directory, randomUUID() + '.tmp');
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(temporary, JSON.stringify({ snapshot, observedAt: Date.now() }), {
      mode: 0o600,
    });
    await rename(temporary, join(directory, String(snapshot.appId) + '.json'));
  } catch {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
};

export const readGameSnapshot = async (root: string, account: string, appId: string) => {
  if (!/^[a-f0-9]{64}$/.test(account) || !/^[1-9]\d{0,9}$/.test(appId)) return null;
  try {
    const raw = await readFile(join(root, account, appId + '.json'), 'utf8');
    const { snapshot, observedAt } = JSON.parse(raw) as {
      snapshot?: unknown;
      observedAt?: unknown;
    };
    const parsed = liveAchievementReportSchema.safeParse(snapshot);
    if (
      parsed.success &&
      parsed.data.accountBinding === account &&
      String(parsed.data.appId) === appId &&
      typeof observedAt === 'number' &&
      Number.isFinite(observedAt)
    )
      return { snapshot: parsed.data, observedAt };
  } catch {
    // Missing or unreadable snapshots are cache misses.
  }
  return null;
};

export const mergeSnapshotCounts = async (root: string, cached: CachedAchievementCounts) => {
  const filenames = await readdir(join(root, cached.account)).catch(() => []);
  for (const filename of filenames) {
    const id = /^([1-9]\d{0,9})\.json$/.exec(filename)?.[1];
    if (!id) continue;
    const entry = await readGameSnapshot(root, cached.account, id);
    if (!entry) continue;
    const totals = achievementTotals(entry.snapshot, entry.observedAt);
    if (totals && totals.observedAt > (cached.byApp[id]?.observedAt ?? 0))
      cached.byApp[id] = totals;
  }
  return cached;
};
