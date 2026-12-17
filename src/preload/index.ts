import { contextBridge, ipcRenderer } from 'electron';
import type { CachedGameDetails, StudioApi } from '../shared/studioApi.js';
import type { LiveAchievementReport } from '../shared/schemas/steamProtocol.js';

const api: StudioApi = {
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
