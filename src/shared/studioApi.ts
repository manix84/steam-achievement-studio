import type { LiveAchievementReport, SteamDiagnostic } from './schemas/steamProtocol.js';

export type StudioMode = 'local' | 'mock';
export interface CachedAchievement {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  lockedIcon: string | null;
}

export interface CachedGameDetails {
  logo: string | null;
  schema: {
    achievements: CachedAchievement[];
    stats: { id: string; name: string }[];
  } | null;
}

export interface StudioApi {
  getMode: () => Promise<StudioMode>;
  getDiagnostics: () => Promise<SteamDiagnostic>;
  setOnline: (enabled: boolean) => Promise<void>;
  getArtwork: (appId: string, kind?: 'cover' | 'logo' | 'hero') => Promise<string | null>;
  getGameDetails: (appId: string) => Promise<CachedGameDetails | null>;
  getAchievementIcon: (appId: string, filename: string) => Promise<string | null>;
  readAchievements: (appId: string) => Promise<LiveAchievementReport>;
}
