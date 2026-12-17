import { z } from 'zod';

export const liveAchievementReportSchema = z.object({
  appId: z.number().int().positive().max(0xffffffff),
  achievements: z.array(
    z.object({
      id: z.string(),
      unlocked: z.boolean().nullable(),
      unlockTime: z.number().int().positive().nullable(),
    }),
  ),
});
export type LiveAchievementReport = z.infer<typeof liveAchievementReportSchema>;

export const protocolVersion = '0.1.0' as const;

export const steamCapabilitySchema = z.object({
  installationDetection: z.boolean(),
  processDetection: z.boolean(),
  libraryDiscovery: z.boolean(),
  libraryLoading: z.boolean(),
  steamConnection: z.boolean(),
  activeAccount: z.boolean(),
  gameLibrary: z.boolean(),
  achievementRead: z.boolean(),
  statisticRead: z.boolean(),
  writes: z.boolean(),
});

export const steamDiagnosticSchema = z.object({
  protocolVersion: z.literal(protocolVersion),
  platform: z.enum(['windows', 'linux', 'macos']),
  architecture: z.string().min(1),
  installationPath: z.string().min(1).nullable(),
  running: z.boolean(),
  processDetectionError: z.string().nullable(),
  nativeLibraryPath: z.string().min(1).nullable(),
  installedLibrary: z
    .object({
      games: z.array(
        z.object({
          appId: z.string().regex(/^[1-9]\d{0,9}$/),
          name: z.string().min(1),
          lastPlayed: z.number().int().positive().nullable(),
        }),
      ),
      skipped: z.number().int().nonnegative(),
      previouslyPlayed: z.array(
        z.object({
          appId: z.string().regex(/^[1-9]\d{0,9}$/),
          name: z.string().min(1).nullable(),
          lastPlayed: z.number().int().positive().nullable(),
        }),
      ),
    })
    .optional(),
  libraryProbe: z.enum(['not-requested', 'loaded', 'failed']),
  libraryProbeError: z.string().nullable(),
  capabilities: steamCapabilitySchema,
  limitations: z.array(z.string()),
});

export type SteamDiagnostic = z.infer<typeof steamDiagnosticSchema>;
