import { contextBridge, ipcRenderer } from 'electron';
import type {
  CachedGameDetails,
  PreferencesPage,
  SteamWebSyncProgress,
  StudioApi,
} from '../shared/studioApi.js';
import type { LiveAchievementReport } from '../shared/schemas/steamProtocol.js';

const api: StudioApi = {
  setTheme: async (theme) => {
    await ipcRenderer.invoke('studio:theme', theme);
  },
  syncSteamWeb: async (appIds) =>
    (await ipcRenderer.invoke('studio:sync-steam-web', appIds)) as Awaited<
      ReturnType<StudioApi['syncSteamWeb']>
    >,
  onSteamWebProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: SteamWebSyncProgress) => {
      callback(progress);
    };
    ipcRenderer.on('studio:steam-web-progress', listener);
    return () => {
      ipcRenderer.removeListener('studio:steam-web-progress', listener);
    };
  },
  onOpenPreferences: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, page: PreferencesPage) => {
      callback(page);
    };
    ipcRenderer.on('studio:open-preferences', listener);
    return () => {
      ipcRenderer.removeListener('studio:open-preferences', listener);
    };
  },
  getPreferences: async () =>
    (await ipcRenderer.invoke('studio:preferences')) as Awaited<
      ReturnType<StudioApi['getPreferences']>
    >,
  setSteamApiKey: async (key) => {
    await ipcRenderer.invoke('studio:steam-api-key', key);
  },
  openPreferencesLink: async (link) => {
    await ipcRenderer.invoke('studio:preferences-link', link);
  },
  getCommunityAchievementCount: async (appId) =>
    (await ipcRenderer.invoke('studio:community-achievement-count', appId)) as Awaited<
      ReturnType<StudioApi['getCommunityAchievementCount']>
    >,
  getCachedGameSnapshot: async (account, appId) =>
    (await ipcRenderer.invoke(
      'studio:cached-game-snapshot',
      account,
      appId,
    )) as LiveAchievementReport | null,
  getCachedAchievementCounts: async () =>
    (await ipcRenderer.invoke('studio:cached-achievement-counts')) as Awaited<
      ReturnType<StudioApi['getCachedAchievementCounts']>
    >,
  getAchievementRarity: async (appId) =>
    (await ipcRenderer.invoke('studio:achievement-rarity', appId)) as Awaited<
      ReturnType<StudioApi['getAchievementRarity']>
    >,
  writeAchievement: async (change) =>
    (await ipcRenderer.invoke('studio:write-achievement', change)) as LiveAchievementReport | null,
  readAchievements: async (appId) =>
    (await ipcRenderer.invoke('studio:read-achievements', appId)) as LiveAchievementReport,
  getAchievementIcon: async (appId, filename) => {
    const result: unknown = await ipcRenderer.invoke('studio:achievement-icon', appId, filename);
    return typeof result === 'string' ? result : null;
  },
  getGameDetails: async (appId) =>
    (await ipcRenderer.invoke('studio:game-details', appId)) as CachedGameDetails | null,
  setOnline: async (enabled) => {
    await ipcRenderer.invoke('studio:artwork-online', enabled);
  },
  getArtwork: async (appId, kind = 'cover') => {
    const result: unknown = await ipcRenderer.invoke('studio:artwork', appId, kind);
    return typeof result === 'string' ? result : null;
  },
  getDiagnostics: async (): ReturnType<StudioApi['getDiagnostics']> =>
    (await ipcRenderer.invoke('studio:diagnostics')) as Awaited<
      ReturnType<StudioApi['getDiagnostics']>
    >,
  getMode: async () => {
    const mode: unknown = await ipcRenderer.invoke('studio:mode');
    if (mode !== 'mock' && mode !== 'local') throw new Error('Invalid Studio mode');
    return mode;
  },
};

contextBridge.exposeInMainWorld('studio', api);
