import type {
  AchievementWrite,
  LiveAchievementReport,
  SteamDiagnostic,
} from './schemas/steamProtocol.js';

export type StudioMode = 'local' | 'mock';
export interface CachedAchievement {
  id: string;
  name: string;
  description: string;
  icon: string | null;
  lockedIcon: string | null;
  permission: number | null;
  hidden: boolean;
  progress: { statId: string; min: number; max: number } | null;
  groupId?: string | null;
}

export interface CachedAchievementGroup {
  id: string;
  name: string;
}

export interface CachedStat {
  index: string;
  id: string;
  name: string;
  kind: 'integer' | 'float' | 'unsupported';
  min: number | null;
  max: number | null;
  progressTarget?: number;
  incrementOnly: boolean;
  maxChange: number | null;
  permission: number | null;
}

export interface CachedGameDetails {
  webSnapshot?: LiveAchievementReport;
  logo: string | null;
  writeEnabled: boolean;
  schema: {
    achievements: CachedAchievement[];
    groups?: CachedAchievementGroup[];
    stats: CachedStat[];
  } | null;
}

export interface OwnedSteamGame {
  appId: string;
  name: string | null;
  lastPlayed: number | null;
}

export interface SteamWebSyncProgress {
  account: string;
  ownedGames?: OwnedSteamGame[];
  count?: { appId: string; totals: NonNullable<CachedAchievementCounts['byApp'][string]> };
  checked: number;
  total: number;
}

export interface CachedAchievementCounts {
  account: string;
  ownedGames?: OwnedSteamGame[];
  byApp: Record<string, { unlocked: number; total: number; observedAt: number } | undefined>;
}

export type PreferencesPage = 'general' | 'steam' | 'advanced' | 'debugging' | 'about';
export type PreferencesLink = 'steam-key' | 'source' | 'author' | 'sponsor';

export interface StudioApi {
  setTheme: (theme: 'light' | 'dark' | 'system') => Promise<void>;
  syncSteamWeb: (
    appIds: string[],
  ) => Promise<'done' | 'unavailable' | 'restricted' | 'rate-limited' | 'failed'>;
  onSteamWebProgress: (callback: (progress: SteamWebSyncProgress) => void) => () => void;
  onOpenPreferences: (callback: (page: PreferencesPage) => void) => () => void;
  getPreferences: () => Promise<{
    version: string;
    keySource: 'saved' | 'environment' | null;
    secureStorage: boolean;
  }>;
  setSteamApiKey: (key: string | null) => Promise<void>;
  openPreferencesLink: (link: PreferencesLink) => Promise<void>;
  getCommunityAchievementCount: (appId: string) => Promise<{
    account: string;
    totals: NonNullable<CachedAchievementCounts['byApp'][string]>;
  } | null>;
  getCachedGameSnapshot: (account: string, appId: string) => Promise<LiveAchievementReport | null>;
  getCachedAchievementCounts: () => Promise<CachedAchievementCounts | null>;
  getMode: () => Promise<StudioMode>;
  getDiagnostics: () => Promise<SteamDiagnostic>;
  setOnline: (enabled: boolean) => Promise<void>;
  getArtwork: (appId: string, kind?: 'cover' | 'logo' | 'hero') => Promise<string | null>;
  getGameDetails: (appId: string) => Promise<CachedGameDetails | null>;
  getAchievementIcon: (appId: string, filename: string) => Promise<string | null>;
  getAchievementRarity: (appId: string) => Promise<{ id: string; percent: number }[]>;
  readAchievements: (appId: string) => Promise<LiveAchievementReport>;
  writeAchievement: (change: AchievementWrite) => Promise<LiveAchievementReport | null>;
}
