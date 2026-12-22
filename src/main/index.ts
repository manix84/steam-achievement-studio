/// <reference types="electron-vite/node" />

import darkAppIcon from './assets/app-icon.png?asset';
import lightAppIcon from './assets/app-icon-light.png?asset';
import {
  getWebAchievements,
  getWebGameSchema,
  getWebUserStats,
  readWebGameSchema,
} from './steamWebApi.js';
import { readOwnedIndex, syncSteamWebLibrary } from './steamWebSync.js';
import {
  readSteamApiKey,
  resolveSteamApiKey,
  secureKeyStorage,
  setSteamApiKey,
} from './steamApiKey.js';
import type { PreferencesLink, PreferencesPage } from '../shared/studioApi.js';
import { getCommunityAchievementCount } from './communityAchievements.js';
import { mergeSnapshotCounts, readGameSnapshot, saveGameSnapshot } from './gameSnapshotCache.js';
import {
  getCachedAchievementCounts,
  getRecentSteamAccount,
} from '../steam/services/cachedAchievementCounts.js';
import { canSetStat } from '../shared/statBounds.js';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  shell,
  type MenuItemConstructorOptions,
  utilityProcess,
  type IpcMainInvokeEvent,
} from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getAchievementIcon, getArtwork, getLogo, setArtworkOnline } from './artwork.js';
import { getCachedGameSchema } from '../steam/services/gameSchema.js';
import { getAchievementRarity } from './achievementRarity.js';
import { z } from 'zod';
import {
  liveAchievementReportSchema,
  achievementWriteSchema,
  steamDiagnosticSchema,
  type SteamDiagnostic,
} from '../shared/schemas/steamProtocol.js';

const rendererPath = join(__dirname, '../renderer/index.html');
const rendererUrl = new URL(process.env.ELECTRON_RENDERER_URL ?? pathToFileURL(rendererPath).href)
  .href;
const mock = process.argv.includes('--mock');
const supportsWrites = process.platform === 'darwin' && ['arm64', 'x64'].includes(process.arch);

const validateSender = (event: IpcMainInvokeEvent) => {
  const frame = event.senderFrame;
  if (!frame || frame !== event.sender.mainFrame || frame.url !== rendererUrl) {
    throw new Error('Unexpected IPC sender');
  }
};

let pendingReport: Promise<SteamDiagnostic> | undefined;
let onlineEnabled = false;
let rarityNetwork = new AbortController();
const isOnline = () => onlineEnabled;
let liveWorker: ReturnType<typeof utilityProcess.fork> | undefined;
let confirmingWrite = false;
const runSteamWorker = <T>(schema: z.ZodType<T>, args: string[] = [], timeoutMs = 10_000) =>
  new Promise<T>((resolve, reject) => {
    const child = utilityProcess.fork(join(__dirname, 'diagnostics.cjs'), args);
    if (args.length) liveWorker = child;
    const timeout = setTimeout(() => {
      reject(new Error('Steam operation timed out'));
      child.kill();
    }, timeoutMs);
    child.once('exit', () => {
      if (liveWorker === child) liveWorker = undefined;
      clearTimeout(timeout);
      reject(new Error('Steam process exited without a report'));
    });
    child.once('message', (message: unknown) => {
      clearTimeout(timeout);
      const result = z
        .union([z.object({ report: schema }), z.object({ error: z.string() })])
        .safeParse(message);
      if (!result.success) reject(new Error('Invalid Steam report'));
      else if ('error' in result.data) reject(new Error(result.data.error));
      else resolve(result.data.report);
      child.kill();
    });
  });
const getDiagnostics = () => {
  pendingReport ??= runSteamWorker(steamDiagnosticSchema).finally(() => {
    pendingReport = undefined;
  });
  return pendingReport;
};

const currentAppIcon = () => (nativeTheme.shouldUseDarkColors ? darkAppIcon : lightAppIcon);

const updateAppIcon = () => {
  const icon = currentAppIcon();
  if (process.platform === 'darwin') {
    app.dock?.setIcon(icon);
  } else {
    for (const window of BrowserWindow.getAllWindows()) window.setIcon(icon);
  }
};

const createWindow = async () => {
  const window = new BrowserWindow({
    icon: currentAppIcon(),
    width: 1040,
    height: 690,
    minWidth: 640,
    minHeight: 440,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('context-menu', (_event, { isEditable, editFlags }) => {
    if (!isEditable) return;
    Menu.buildFromTemplate([
      { role: 'cut', enabled: editFlags.canCut },
      { role: 'copy', enabled: editFlags.canCopy },
      { role: 'paste', enabled: editFlags.canPaste },
      { type: 'separator' },
      { role: 'selectAll', enabled: editFlags.canSelectAll },
    ]).popup({ window });
  });
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  await window.loadURL(rendererUrl);
};

const preferenceLinks: Record<PreferencesLink, string> = {
  'steam-key': 'https://steamcommunity.com/dev/apikey',
  source: 'https://github.com/manix84/steam-achievement-studio',
  author: 'https://github.com/manix84',
  sponsor: 'https://github.com/sponsors/manix84',
};

const openPreferences = (page: PreferencesPage) => {
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  window?.webContents.send('studio:open-preferences', page);
};

const installMenu = () => {
  const preferences: MenuItemConstructorOptions = {
    label: 'Preferences…',
    accelerator: 'CmdOrCtrl+,',
    click: () => {
      openPreferences('general');
    },
  };
  const about: MenuItemConstructorOptions = {
    label: 'About Steam Achievement Studio',
    click: () => {
      openPreferences('about');
    },
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      process.platform === 'darwin'
        ? {
            label: 'Steam Achievement Studio',
            submenu: [
              about,
              preferences,
              { type: 'separator' },
              { role: 'hide' },
              { role: 'quit' },
            ],
          }
        : { label: 'File', submenu: [preferences, { type: 'separator' }, { role: 'quit' }] },
      { role: 'editMenu' },
      { role: 'viewMenu' },
      { role: 'windowMenu' },
      ...(process.platform === 'darwin' ? [] : [{ role: 'help' as const, submenu: [about] }]),
    ]),
  );
};

void app
  .whenReady()
  .then(async () => {
    updateAppIcon();
    nativeTheme.on('updated', updateAppIcon);
    ipcMain.handle('studio:theme', (event, theme: unknown) => {
      validateSender(event);
      if (theme !== 'system' && theme !== 'light' && theme !== 'dark')
        throw new Error('Invalid theme.');
      nativeTheme.themeSource = theme;
    });
    const snapshotDirectory = join(app.getPath('userData'), 'achievement-snapshots');
    const webSnapshotDirectory = join(app.getPath('userData'), 'steam-web-cache');
    let webSync: ReturnType<typeof syncSteamWebLibrary> | undefined;
    installMenu();
    ipcMain.handle('studio:preferences', async (event) => {
      validateSender(event);
      return {
        version: app.getVersion(),
        keySource: (await resolveSteamApiKey()).source,
        secureStorage: await secureKeyStorage(),
      };
    });
    ipcMain.handle('studio:steam-api-key', async (event, key: unknown) => {
      validateSender(event);
      if (key !== null && (typeof key !== 'string' || key.length > 128))
        throw new Error('Invalid Steam Web API key.');
      await setSteamApiKey(key);
    });
    ipcMain.handle('studio:preferences-link', async (event, link: unknown) => {
      validateSender(event);
      if (typeof link !== 'string' || !Object.hasOwn(preferenceLinks, link))
        throw new Error('Unknown preferences link.');
      await shell.openExternal(preferenceLinks[link as PreferencesLink]);
    });
    ipcMain.handle('studio:artwork-online', (event, enabled: unknown) => {
      validateSender(event);
      if (typeof enabled !== 'boolean') throw new Error('Invalid online setting');
      onlineEnabled = enabled && !mock;
      setArtworkOnline(onlineEnabled);
      if (!onlineEnabled) {
        liveWorker?.kill();
        rarityNetwork.abort();
        rarityNetwork = new AbortController();
      }
    });
    ipcMain.handle('studio:read-achievements', async (event, appId: unknown) => {
      validateSender(event);
      if (
        mock ||
        !onlineEnabled ||
        liveWorker ||
        confirmingWrite ||
        typeof appId !== 'string' ||
        !/^[1-9]\d{0,9}$/.test(appId) ||
        Number(appId) > 0xffffffff
      ) {
        throw new Error('Live Steam read unavailable. Enable Online mode and try again.');
      }
      const report = await runSteamWorker(
        liveAchievementReportSchema,
        ['--read-achievements', appId],
        18_000,
      );
      if (report.appId !== Number(appId)) throw new Error('Steam returned a different App ID');
      await saveGameSnapshot(snapshotDirectory, report);
      return report;
    });
    ipcMain.handle('studio:artwork', (event, appId: unknown, kind: unknown = 'cover') => {
      validateSender(event);
      if (mock || typeof appId !== 'string' || !/^[1-9]\d{0,9}$/.test(appId)) return null;
      if (kind === 'logo') return getLogo(appId);
      return kind === 'cover' || kind === 'hero' ? getArtwork(appId, kind) : null;
    });
    ipcMain.handle('studio:game-details', async (event, appId: unknown) => {
      validateSender(event);
      if (mock || typeof appId !== 'string' || !/^[1-9]\d{0,9}$/.test(appId)) return null;
      const signal = rarityNetwork.signal;
      const [logo, schema] = await Promise.all([getLogo(appId), getCachedGameSchema(appId)]);
      if (schema && supportsWrites) return { logo, schema, writeEnabled: true };
      const savedSchema = schema ?? (await readWebGameSchema(webSnapshotDirectory, appId));
      if (!onlineEnabled || signal.aborted)
        return { logo, schema: savedSchema, writeEnabled: false };
      const [key, account] = await Promise.all([readSteamApiKey(), getRecentSteamAccount()]);
      if (!key || !account) return { logo, schema: savedSchema, writeEnabled: false };
      signal.throwIfAborted();
      const saved = await readGameSnapshot(webSnapshotDirectory, account.binding, appId);
      const [webSchema, achievements, stats] = await Promise.all([
        schema ??
          getWebGameSchema(webSnapshotDirectory, appId, key, signal).catch(() => savedSchema),
        saved?.snapshot ??
          getWebAchievements(Number(appId), account.steamId, account.binding, key, signal).catch(
            () => null,
          ),
        getWebUserStats(appId, account.steamId, key, signal).catch(() => []),
      ]);
      signal.throwIfAborted();
      const webSnapshot =
        achievements || stats.length
          ? {
              appId: Number(appId),
              accountBinding: account.binding,
              achievements: achievements?.achievements ?? [],
              stats: stats.length ? stats : (achievements?.stats ?? []),
            }
          : null;
      if (webSnapshot && achievements) await saveGameSnapshot(webSnapshotDirectory, webSnapshot);
      return {
        logo,
        schema: webSchema ?? savedSchema,
        writeEnabled: false,
        ...(webSnapshot && { webSnapshot }),
      };
    });
    ipcMain.handle('studio:achievement-rarity', (event, appId: unknown) => {
      validateSender(event);
      if (mock || typeof appId !== 'string' || !/^[1-9]\d{0,9}$/.test(appId)) return [];
      return getAchievementRarity(appId, onlineEnabled ? rarityNetwork.signal : null);
    });
    ipcMain.handle('studio:write-achievement', async (event, payload: unknown) => {
      validateSender(event);
      const change = achievementWriteSchema.parse(payload);
      if (mock || !onlineEnabled || !supportsWrites || liveWorker || confirmingWrite) {
        throw new Error('Steam writes unavailable or a Steam operation is already running');
      }
      confirmingWrite = true;
      try {
        const schema = await getCachedGameSchema(change.appId);
        const definitions = new Map(schema?.achievements.map((item) => [item.id, item]));
        const summary = change.changes.map(({ id, desired }) => {
          const item = definitions.get(id);
          if (!item || item.permission !== 0)
            throw new Error('An achievement is unknown or protected');
          return (desired ? 'Unlock ' : 'Reset ') + item.name;
        });
        for (const { id, original, desired } of change.statChanges ?? []) {
          const stat = schema?.stats.find((item) => item.id === id);
          if (!stat || !canSetStat(stat, original, desired))
            throw new Error('A statistic is unknown, protected, or outside its limits');
          summary.push(`${stat.name}: ${String(original)} → ${String(desired)}`);
        }
        const parent = BrowserWindow.fromWebContents(event.sender);
        if (!parent) throw new Error('Could not open the Steam confirmation');
        const { response } = await dialog.showMessageBox(parent, {
          type: 'warning',
          buttons: ['Cancel', 'Commit changes'],
          defaultId: 0,
          cancelId: 0,
          message: `Commit ${String(summary.length)} Steam change${summary.length === 1 ? '' : 's'}?`,
          detail:
            'Steam App ' +
            change.appId +
            '. Confirm the game is closed and that these changes are permitted for this single-player game. SAS will save a backup and verify the result.\n\n' +
            summary.join('\n'),
        });
        if (response !== 1) return null;
        validateSender(event);
        if (!isOnline()) throw new Error('SAS switched Offline before committing');
        const snapshot = await runSteamWorker(
          liveAchievementReportSchema,
          [
            '--write-achievement',
            JSON.stringify(change),
            join(app.getPath('userData'), 'achievement-backups'),
          ],
          35_000,
        );
        await saveGameSnapshot(snapshotDirectory, snapshot);
        return snapshot;
      } finally {
        confirmingWrite = false;
      }
    });
    ipcMain.handle('studio:achievement-icon', (event, appId: unknown, filename: unknown) => {
      validateSender(event);
      if (
        mock ||
        typeof appId !== 'string' ||
        !/^[1-9]\d{0,9}$/.test(appId) ||
        typeof filename !== 'string' ||
        !/^[a-f0-9]{40}\.jpg$/i.test(filename)
      )
        return null;
      return getAchievementIcon(appId, filename);
    });
    ipcMain.handle('studio:mode', (event) => {
      validateSender(event);
      return mock ? 'mock' : 'local';
    });
    ipcMain.handle('studio:community-achievement-count', async (event, appId: unknown) => {
      validateSender(event);
      if (
        mock ||
        !onlineEnabled ||
        typeof appId !== 'string' ||
        !/^[1-9]\d{0,9}$/.test(appId) ||
        Number(appId) > 0xffffffff
      )
        return null;
      return getCommunityAchievementCount(
        Number(appId),
        rarityNetwork.signal,
        await readSteamApiKey(),
      ).catch(() => null);
    });
    ipcMain.handle('studio:sync-steam-web', async (event, requested: unknown) => {
      validateSender(event);
      if (mock || !onlineEnabled) return 'unavailable';
      if (webSync) return webSync;
      const ids = z
        .array(
          z
            .string()
            .regex(/^[1-9]\d{0,9}$/)
            .refine((id) => Number(id) <= 0xffffffff),
        )
        .max(30_000)
        .parse(requested);
      const signal = rarityNetwork.signal;
      const key = await readSteamApiKey();
      if (!key || signal.aborted) return 'unavailable';
      webSync ??= syncSteamWebLibrary(
        webSnapshotDirectory,
        snapshotDirectory,
        ids,
        key,
        signal,
        (progress) => {
          if (!signal.aborted && !event.sender.isDestroyed())
            event.sender.send('studio:steam-web-progress', progress);
        },
      ).finally(() => {
        webSync = undefined;
      });
      return webSync;
    });
    ipcMain.handle('studio:cached-achievement-counts', async (event) => {
      validateSender(event);
      const cached = mock ? null : await getCachedAchievementCounts();
      if (!cached) return null;
      const [counts, owned] = await Promise.all([
        mergeSnapshotCounts(
          webSnapshotDirectory,
          await mergeSnapshotCounts(snapshotDirectory, cached),
        ),
        readOwnedIndex(webSnapshotDirectory, cached.account),
      ]);
      return owned ? { ...counts, ownedGames: owned } : counts;
    });
    ipcMain.handle(
      'studio:cached-game-snapshot',
      async (event, account: unknown, appId: unknown) => {
        validateSender(event);
        if (mock || typeof account !== 'string' || typeof appId !== 'string') return null;
        const entry =
          (await readGameSnapshot(snapshotDirectory, account, appId)) ??
          (await readGameSnapshot(webSnapshotDirectory, account, appId));
        return entry?.snapshot ?? null;
      },
    );
    ipcMain.handle('studio:diagnostics', (event) => {
      validateSender(event);
      if (mock) throw new Error('Steam diagnostics require local mode');
      return getDiagnostics();
    });
    await createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow();
    });
  })
  .catch((error: unknown) => {
    console.error(error);
    app.exit(1);
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
