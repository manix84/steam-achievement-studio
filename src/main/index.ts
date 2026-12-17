import { app, BrowserWindow, ipcMain, utilityProcess, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getAchievementIcon, getArtwork, getLogo, setArtworkOnline } from './artwork.js';
import { getCachedGameSchema } from '../steam/services/gameSchema.js';
import { z } from 'zod';
import {
  liveAchievementReportSchema,
  steamDiagnosticSchema,
  type SteamDiagnostic,
} from '../shared/schemas/steamProtocol.js';

const rendererPath = join(__dirname, '../renderer/index.html');
const rendererUrl = new URL(process.env.ELECTRON_RENDERER_URL ?? pathToFileURL(rendererPath).href)
  .href;
const mock = process.argv.includes('--mock');

const validateSender = (event: IpcMainInvokeEvent) => {
  const frame = event.senderFrame;
  if (!frame || frame !== event.sender.mainFrame || frame.url !== rendererUrl) {
    throw new Error('Unexpected IPC sender');
  }
};

let pendingReport: Promise<SteamDiagnostic> | undefined;
let onlineEnabled = false;
let liveWorker: ReturnType<typeof utilityProcess.fork> | undefined;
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

const createWindow = async () => {
  const window = new BrowserWindow({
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
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  await window.loadURL(rendererUrl);
};

void app
  .whenReady()
  .then(async () => {
    ipcMain.handle('studio:artwork-online', (event, enabled: unknown) => {
      validateSender(event);
      if (typeof enabled !== 'boolean') throw new Error('Invalid online setting');
      onlineEnabled = enabled && !mock;
      setArtworkOnline(onlineEnabled);
      if (!onlineEnabled) liveWorker?.kill();
    });
    ipcMain.handle('studio:read-achievements', async (event, appId: unknown) => {
      validateSender(event);
      if (
        mock ||
        !onlineEnabled ||
        liveWorker ||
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
      const [logo, schema] = await Promise.all([getLogo(appId), getCachedGameSchema(appId)]);
      return { logo, schema };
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
