import { PALETTES } from '@/theme/tokens';
import {
  AppRule,
  AppUsageSnapshot,
  CategoryRule,
  DifficultyLevel,
  QuoteItem,
  SwapActivity,
  TimeSchedule,
  UserPreferences,
} from '@/types/stillness';

import { NativeMonitorConfig } from './screenTimeBridge';

export function resolveCategoryDifficulty(
  category: CategoryRule,
  globalDifficulty: DifficultyLevel
): DifficultyLevel {
  return category.difficultyOverride ?? globalDifficulty;
}

export function isScheduleActiveNow(schedule: TimeSchedule, now: Date = new Date()): boolean {
  if (!schedule.enabled) return false;

  const day = now.getDay();
  const minuteOfDay = now.getHours() * 60 + now.getMinutes();

  if (schedule.startMinute <= schedule.endMinute) {
    // Same-day schedule (e.g., 09:00 - 17:00)
    return (
      schedule.daysOfWeek.includes(day) &&
      minuteOfDay >= schedule.startMinute &&
      minuteOfDay < schedule.endMinute
    );
  }

  // Overnight wrap (e.g., 22:00 - 07:30)
  const prevDay = (day + 6) % 7;
  if (minuteOfDay >= schedule.startMinute && schedule.daysOfWeek.includes(day)) {
    return true;
  }
  if (minuteOfDay < schedule.endMinute && schedule.daysOfWeek.includes(prevDay)) {
    return true;
  }
  return false;
}

export function formatMinutesToClock(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatDurationCompact(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export interface CategoryUsageSummary {
  category: CategoryRule;
  usedMinutes: number;
  limitMinutes: number;
  ratio: number;
  isExceeded: boolean;
  effectiveDifficulty: DifficultyLevel;
  apps: {
    rule: AppRule;
    usedMinutes: number;
    isExceeded: boolean;
  }[];
}

export function computeCategorySummaries(
  categories: CategoryRule[],
  apps: AppRule[],
  usageSnapshots: AppUsageSnapshot[],
  globalDifficulty: DifficultyLevel
): CategoryUsageSummary[] {
  const usageMap = new Map<string, number>();
  for (const snap of usageSnapshots) {
    usageMap.set(snap.packageName, snap.usedMinutesToday);
  }

  return categories.map((cat) => {
    const catApps = apps.filter((a) => a.categoryId === cat.id && a.enabled);
    let totalUsed = 0;
    const appDetails = catApps.map((rule) => {
      const used = usageMap.get(rule.packageName) ?? 0;
      totalUsed += used;
      const appExceeded = rule.dailyLimitMinutes !== null && used >= rule.dailyLimitMinutes;
      return { rule, usedMinutes: used, isExceeded: appExceeded };
    });

    const ratio = cat.dailyLimitMinutes > 0 ? totalUsed / cat.dailyLimitMinutes : 0;
    return {
      category: cat,
      usedMinutes: totalUsed,
      limitMinutes: cat.dailyLimitMinutes,
      ratio,
      isExceeded: cat.enabled && cat.dailyLimitMinutes > 0 && totalUsed >= cat.dailyLimitMinutes,
      effectiveDifficulty: resolveCategoryDifficulty(cat, globalDifficulty),
      apps: appDetails,
    };
  });
}

export function buildNativeMonitorConfig(
  preferences: UserPreferences,
  categories: CategoryRule[],
  apps: AppRule[],
  schedules: TimeSchedule[],
  quotes: QuoteItem[],
  swaps: SwapActivity[],
  isPro: boolean,
  systemIsDark: boolean = false
): NativeMonitorConfig {
  const effectiveGlobal: DifficultyLevel =
    !isPro && preferences.globalDifficulty === 'hard' ? 'medium' : preferences.globalDifficulty;

  const palette =
    preferences.themeId === 'system'
      ? systemIsDark
        ? PALETTES.hearth
        : PALETTES.linen
      : (PALETTES[preferences.themeId] ?? PALETTES.linen);

  const matchingQuotes = quotes.filter((q) => {
    if (preferences.quoteTone === 'custom') return q.isCustom;
    return q.tone === preferences.quoteTone || q.isCustom;
  });
  const activeQuotes = matchingQuotes.length > 0 ? matchingQuotes : quotes;

  return {
    enabled: preferences.monitorEnabled,
    globalDifficulty: effectiveGlobal,
    focusSessionUntilMs: preferences.focusSessionUntilMs,
    focusSessionLabel: preferences.focusSessionLabel,
    categories: categories.map((cat) => {
      const resolved = resolveCategoryDifficulty(cat, effectiveGlobal);
      const gatedDifficulty: DifficultyLevel = !isPro && resolved === 'hard' ? 'medium' : resolved;
      return {
        id: cat.id,
        name: cat.name,
        dailyLimitMinutes: cat.dailyLimitMinutes,
        effectiveDifficulty: gatedDifficulty,
        sessionCapMinutes: cat.sessionCapMinutes,
        sessionCooldownMinutes: cat.sessionCooldownMinutes,
        mindfulLaunchPause: cat.mindfulLaunchPause,
        enabled: cat.enabled,
      };
    }),
    apps: apps.map((app) => ({
      packageName: app.packageName,
      appName: app.appName,
      categoryId: app.categoryId,
      dailyLimitMinutes: app.dailyLimitMinutes,
      enabled: app.enabled,
    })),
    schedules: schedules.map((s) => ({
      id: s.id,
      name: s.name,
      startMinute: s.startMinute,
      endMinute: s.endMinute,
      daysOfWeek: s.daysOfWeek,
      categoryIds: s.categoryIds,
      difficulty: !isPro && s.difficulty === 'hard' ? 'medium' : s.difficulty,
      enabled: s.enabled,
    })),
    quotes: activeQuotes.map((q) => ({ text: q.text, author: q.author })),
    swapIdeas: swaps.map((s) => s.title),
    theme: {
      background: palette.background,
      surface: palette.surface,
      border: palette.border,
      text: palette.text,
      textMuted: palette.textMuted,
      primary: palette.primary,
      primarySoft: palette.primarySoft,
      primaryText: palette.primaryText,
      surfaceSubtle: palette.surfaceSubtle,
    },
  };
}

export function isHardModeLocked(preferences: UserPreferences, nowMs: number = Date.now()): boolean {
  return preferences.hardModeLockUntilMs !== null && preferences.hardModeLockUntilMs > nowMs;
}

export function getHardModeLockRemainingMinutes(
  preferences: UserPreferences,
  nowMs: number = Date.now()
): number {
  if (!preferences.hardModeLockUntilMs || preferences.hardModeLockUntilMs <= nowMs) return 0;
  return Math.ceil((preferences.hardModeLockUntilMs - nowMs) / 60_000);
}
