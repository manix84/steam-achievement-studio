import { z } from 'zod';

export const liveAchievementReportSchema = z.object({
  appId: z.number().int().positive().max(0xffffffff),
  accountBinding: z.string().regex(/^[a-f0-9]{64}$/),
  stats: z.array(z.object({ id: z.string(), value: z.number().nullable() })),
  achievements: z.array(
    z.object({
      id: z.string(),
      unlocked: z.boolean().nullable(),
      unlockTime: z.number().int().positive().nullable(),
    }),
  ),
});
export type LiveAchievementReport = z.infer<typeof liveAchievementReportSchema>;

const achievementChangeSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(255)
      .refine((value) => !value.includes('\0')),
    original: z.boolean(),
    desired: z.boolean(),
  })
  .refine(({ original, desired }) => original !== desired);
const statChangeSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(255)
      .refine((id) => !id.includes('\0')),
    original: z.number(),
    desired: z.number(),
  })
  .refine(({ original, desired }) => original !== desired);
export type StatChange = z.infer<typeof statChangeSchema>;

export const achievementWriteSchema = z
  .object({
    appId: z
      .string()
      .regex(/^[1-9]\d{0,9}$/)
      .refine((id) => Number(id) <= 0xffffffff),
    accountBinding: z.string().regex(/^[a-f0-9]{64}$/),
    changes: z.array(achievementChangeSchema).max(100),
    statChanges: z.array(statChangeSchema).max(100).optional(),
  })
  .refine(
    ({ changes, statChanges = [] }) =>
      changes.length + statChanges.length > 0 &&
      new Set(changes.map(({ id }) => id)).size === changes.length &&
      new Set(statChanges.map(({ id }) => id)).size === statChanges.length,
  );
export type AchievementWrite = z.infer<typeof achievementWriteSchema>;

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
