export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export type QuoteTone = 'warm' | 'stoic' | 'playful' | 'custom';

export type CozyThemeId = 'linen' | 'hearth' | 'sage' | 'dusk' | 'system';

export type MoodOption = 'tired' | 'restless' | 'stressed' | 'bored' | 'curious';

export interface CategoryRule {
  id: string;
  name: string;
  icon: string;
  color: string;
  dailyLimitMinutes: number;
  /** Optional per-category override; null inherits the global difficulty preset */
  difficultyOverride: DifficultyLevel | null;
  /** Optional continuous sitting cap (e.g. 10 min per sitting); null disables session caps */
  sessionCapMinutes: number | null;
  /** Cooldown breather in minutes after hitting a session cap */
  sessionCooldownMinutes: number;
  /** Show a calm 5-second "is this intentional?" pause when opening apps in this category */
  mindfulLaunchPause: boolean;
  enabled: boolean;
  sortOrder: number;
}

export interface AppRule {
  id: string;
  packageName: string;
  appName: string;
  categoryId: string | null;
  /** Optional individual daily budget; null means governed solely by its category */
  dailyLimitMinutes: number | null;
  enabled: boolean;
}

export interface TimeSchedule {
  id: string;
  name: string;
  /** Minutes since midnight, e.g. 22:00 = 1320 */
  startMinute: number;
  /** Minutes since midnight, e.g. 08:00 = 480 (supports overnight wrap) */
  endMinute: number;
  /** Comma-separated JS day indices 0..6 (0 = Sunday) */
  daysOfWeek: number[];
  /** Empty array means applies to all tracked categories */
  categoryIds: string[];
  difficulty: DifficultyLevel;
  enabled: boolean;
}

export interface QuoteItem {
  id: string;
  text: string;
  author: string;
  tone: QuoteTone;
  isCustom: boolean;
}

export interface SwapActivity {
  id: string;
  title: string;
  durationMinutes: number;
  moods: MoodOption[];
  isCustom: boolean;
}

export interface UserPreferences {
  onboardingCompleted: boolean;
  globalDifficulty: DifficultyLevel;
  themeId: CozyThemeId;
  quoteTone: QuoteTone;
  /** Hard-mode edit cooldown end timestamp (epoch ms) */
  hardModeLockUntilMs: number | null;
  hardModeCooldownMinutes: number;
  monitorEnabled: boolean;
  /** Free/Pro dev preview switch (never uploaded anywhere) */
  devProOverride: boolean;
  /** Optional user-entered interests for zero-log AI Coach */
  coachInterests: string[];
  coachWorkerUrl: string;
  dailyBaselineMinutes: number;
  /** User-chosen baseline override; null auto-calibrates from past 6-day tracked average */
  customBaselineMinutes: number | null;
  /** Active 1-Tap Focus Session end timestamp (epoch ms), null when idle */
  focusSessionUntilMs: number | null;
  focusSessionDurationMinutes: number;
  focusSessionLabel: string;
  completedFocusSessions: number;
}

export interface InstalledAppInfo {
  packageName: string;
  appName: string;
  categoryHint?: 'social' | 'games' | 'video' | 'news' | 'other';
  /** Base64 PNG data URI cached locally on-device from Android PackageManager */
  iconUri?: string | null;
}

export interface AppUsageSnapshot {
  packageName: string;
  usedMinutesToday: number;
  lastUsedTimestamp: number;
}

export interface DailyPackageUsage {
  dateKey: string; // YYYY-MM-DD
  packageName: string;
  usedMinutes: number;
}

export interface HourlyPackageUsage {
  hour: number; // 0..23
  packageName: string;
  usedMinutes: number;
}

export interface WeeklyUsagePayload {
  daily: DailyPackageUsage[];
  hourly: HourlyPackageUsage[];
}

export interface PermissionStatus {
  usageAccess: boolean;
  overlayPermission: boolean;
  notifications: boolean;
  batteryUnrestricted?: boolean;
  deviceManufacturer?: string;
  platformSupported: boolean;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  source: 'ai' | 'offline';
}

export interface DailyStat {
  dateKey: string; // YYYY-MM-DD
  trackedMinutes: number;
  reclaimedMinutes: number;
  stayedWithinLimits: boolean;
  interventionsHeeded: number;
}

export interface FreeTierLimits {
  maxCategories: number;
  maxApps: number;
  maxSchedules: number;
}

export const FREE_TIER_LIMITS: FreeTierLimits = {
  maxCategories: 3,
  maxApps: 5,
  maxSchedules: 1,
};
