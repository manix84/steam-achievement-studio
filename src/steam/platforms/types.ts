export type SupportedPlatform = 'windows' | 'linux' | 'macos';

export interface PlatformSteamPaths {
  platform: SupportedPlatform;
  installations: readonly string[];
  processNames: readonly string[];
  libraryRelativePaths: readonly string[];
}
