import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState, AppStateStatus, useColorScheme } from 'react-native';

import {
  addCustomQuote as dbAddQuote,
  addSwapActivity as dbAddSwap,
  appendCoachMessage as dbAppendCoachMessage,
  clearCoachMessages as dbClearCoachMessages,
  deleteAppRule as dbDeleteAppRule,
  deleteCategory as dbDeleteCategory,
  deleteQuote as dbDeleteQuote,
  deleteSchedule as dbDeleteSchedule,
  deleteSwapActivity as dbDeleteSwap,
  getTodayDateKey,
  loadAllLocalData,
  savePreferences as dbSavePreferences,
  upsertAppRule as dbUpsertAppRule,
  upsertCategory as dbUpsertCategory,
  upsertDailyStat as dbUpsertDailyStat,
  upsertSchedule as dbUpsertSchedule,
  wipeAllLocalData as dbWipeAllLocalData,
} from '@/db/database';
import { DEFAULT_PREFERENCES } from '@/db/seed';
import { resolveEntitlements } from '@/services/entitlements';
import {
  computeAutoBaselineMinutes,
  computeMilestoneProgress,
  computePeakWindow,
  MilestoneProgress,
  PeakWindowInsight,
} from '@/services/insights';
import {
  buildNativeMonitorConfig,
  CategoryUsageSummary,
  computeCategorySummaries,
  isHardModeLocked,
} from '@/services/ruleEngine';
import { hasNativeMonitorModule, ScreenTimeBridge } from '@/services/screenTimeBridge';
import {
  AppRule,
  AppUsageSnapshot,
  CategoryRule,
  CoachMessage,
  DailyStat,
  DifficultyLevel,
  InstalledAppInfo,
  PermissionStatus,
  QuoteItem,
  SwapActivity,
  TimeSchedule,
  UserPreferences,
  WeeklyUsagePayload,
} from '@/types/stillness';

interface StillnessContextValue {
  ready: boolean;
  isPro: boolean;
  entitlementSource: 'dev_preview' | 'revenuecat' | 'free';
  isNativeMonitorAvailable: boolean;
  monitorRunning: boolean;
  hardModeLocked: boolean;

  preferences: UserPreferences;
  categories: CategoryRule[];
  apps: AppRule[];
  schedules: TimeSchedule[];
  quotes: QuoteItem[];
  swaps: SwapActivity[];
  dailyStats: DailyStat[];
  coachMessages: CoachMessage[];

  installedApps: InstalledAppInfo[];
  appIconsByPackage: Record<string, string>;
  usageSnapshots: AppUsageSnapshot[];
  weeklyUsage: WeeklyUsagePayload;
  categorySummaries: CategoryUsageSummary[];
  permissions: PermissionStatus;

  totalTrackedMinutesToday: number;
  reclaimedMinutesToday: number;
  effectiveBaselineMinutes: number;
  autoBaselineMinutes: number;
  urgesResistedToday: number;
  currentStreakDays: number;
  peakScrollWindow: PeakWindowInsight | null;
  milestoneProgress: MilestoneProgress;

  paywallVisible: boolean;
  paywallReason: string | null;
  openPaywall: (reason?: string) => void;
  closePaywall: () => void;

  refreshSystemState: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  setGlobalDifficulty: (level: DifficultyLevel) => Promise<boolean>;
  activateHardModeLock: (minutes?: number) => Promise<void>;
  startFocusSession: (durationMinutes: number, label: string) => Promise<void>;
  endFocusSession: (completed?: boolean) => Promise<void>;

  saveCategory: (cat: CategoryRule) => Promise<void>;
  removeCategory: (id: string) => Promise<void>;
  saveAppRule: (rule: AppRule) => Promise<void>;
  removeAppRule: (id: string) => Promise<void>;
  saveSchedule: (sched: TimeSchedule) => Promise<void>;
  removeSchedule: (id: string) => Promise<void>;
  saveQuote: (quote: QuoteItem) => Promise<void>;
  removeQuote: (id: string) => Promise<void>;
  saveSwap: (swap: SwapActivity) => Promise<void>;
  removeSwap: (id: string) => Promise<void>;
  addCoachMessage: (msg: CoachMessage) => Promise<void>;
  clearCoachHistory: () => Promise<void>;
  toggleMonitoringService: (enabled: boolean) => Promise<void>;
  resetAllLocalData: () => Promise<void>;
}

const StillnessContext = createContext<StillnessContextValue | null>(null);

export function StillnessProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [categories, setCategories] = useState<CategoryRule[]>([]);
  const [apps, setApps] = useState<AppRule[]>([]);
  const [schedules, setSchedules] = useState<TimeSchedule[]>([]);
  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [swaps, setSwaps] = useState<SwapActivity[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([]);
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);

  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [usageSnapshots, setUsageSnapshots] = useState<AppUsageSnapshot[]>([]);
  const [weeklyUsage, setWeeklyUsage] = useState<WeeklyUsagePayload>({ daily: [], hourly: [] });
  const [urgesResistedToday, setUrgesResistedToday] = useState(0);
  const [monitorRunning, setMonitorRunning] = useState(false);
  const [permissions, setPermissions] = useState<PermissionStatus>({
    usageAccess: false,
    overlayPermission: false,
    notifications: false,
    platformSupported: false,
  });

  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const systemIsDark = useColorScheme() === 'dark';

  const entitlement = useMemo(() => resolveEntitlements(preferences), [preferences]);
  const isPro = entitlement.isPro;
  const hardModeLocked = useMemo(() => isHardModeLocked(preferences), [preferences]);

  const appIconsByPackage = useMemo(() => {
    const map: Record<string, string> = {};
    for (const app of installedApps) {
      if (app.iconUri) {
        map[app.packageName] = app.iconUri;
      }
    }
    return map;
  }, [installedApps]);

  const hydrate = useCallback(async () => {
    const data = await loadAllLocalData();
    setPreferences(data.preferences);
    setCategories(data.categories);
    setApps(data.apps);
    setSchedules(data.schedules);
    setQuotes(data.quotes);
    setSwaps(data.swaps);
    setDailyStats(data.dailyStats);
    setCoachMessages(data.coachMessages);
    setReady(true);
  }, []);

  const refreshSystemState = useCallback(async () => {
    const [perms, installed, usage, weekly, running, urges] = await Promise.all([
      ScreenTimeBridge.getPermissionStatus(),
      ScreenTimeBridge.getInstalledApps(),
      ScreenTimeBridge.getTodayUsageStats(),
      ScreenTimeBridge.getWeeklyUsageStats(),
      ScreenTimeBridge.isMonitoringRunning(),
      ScreenTimeBridge.getTodayUrgesResisted(),
    ]);
    setPermissions(perms);
    setInstalledApps(installed);
    setUsageSnapshots(usage);
    setWeeklyUsage(weekly);
    setMonitorRunning(running);
    setUrgesResistedToday(urges);
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const data = await loadAllLocalData();
      if (!active) return;
      setPreferences(data.preferences);
      setCategories(data.categories);
      setApps(data.apps);
      setSchedules(data.schedules);
      setQuotes(data.quotes);
      setSwaps(data.swaps);
      setDailyStats(data.dailyStats);
      setCoachMessages(data.coachMessages);
      setReady(true);

      const [perms, installed, usage, weekly, running, urges] = await Promise.all([
        ScreenTimeBridge.getPermissionStatus(),
        ScreenTimeBridge.getInstalledApps(),
        ScreenTimeBridge.getTodayUsageStats(),
        ScreenTimeBridge.getWeeklyUsageStats(),
        ScreenTimeBridge.isMonitoringRunning(),
        ScreenTimeBridge.getTodayUrgesResisted(),
      ]);
      if (!active) return;
      setPermissions(perms);
      setInstalledApps(installed);
      setUsageSnapshots(usage);
      setWeeklyUsage(weekly);
      setMonitorRunning(running);
      setUrgesResistedToday(urges);
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void refreshSystemState();
      }
    });
    return () => sub.remove();
  }, [refreshSystemState]);

  // Keep native background monitor synchronized whenever rules/preferences/theme change
  useEffect(() => {
    if (!ready) return;
    const config = buildNativeMonitorConfig(
      preferences,
      categories,
      apps,
      schedules,
      quotes,
      swaps,
      isPro,
      systemIsDark
    );
    void ScreenTimeBridge.syncMonitorConfig(config);
  }, [ready, preferences, categories, apps, schedules, quotes, swaps, isPro, systemIsDark]);

  const categorySummaries = useMemo(
    () => computeCategorySummaries(categories, apps, usageSnapshots, preferences.globalDifficulty),
    [categories, apps, usageSnapshots, preferences.globalDifficulty]
  );

  const totalTrackedMinutesToday = useMemo(() => {
    const trackedPackages = new Set(apps.filter((a) => a.enabled).map((a) => a.packageName));
    return usageSnapshots.reduce((sum, snap) => {
      if (trackedPackages.has(snap.packageName)) {
        return sum + snap.usedMinutesToday;
      }
      return sum;
    }, 0);
  }, [apps, usageSnapshots]);

  const autoBaselineMinutes = useMemo(() => {
    const trackedPackages = new Set(apps.filter((a) => a.enabled).map((a) => a.packageName));
    return computeAutoBaselineMinutes(
      weeklyUsage.daily,
      trackedPackages,
      getTodayDateKey(),
      preferences.dailyBaselineMinutes
    );
  }, [apps, weeklyUsage.daily, preferences.dailyBaselineMinutes]);

  const effectiveBaselineMinutes = preferences.customBaselineMinutes ?? autoBaselineMinutes;

  const reclaimedMinutesToday = useMemo(() => {
    return Math.max(0, effectiveBaselineMinutes - totalTrackedMinutesToday);
  }, [effectiveBaselineMinutes, totalTrackedMinutesToday]);

  const todayInterventionsHeeded = useMemo(() => {
    const todayKey = getTodayDateKey();
    const stored = dailyStats.find((d) => d.dateKey === todayKey)?.interventionsHeeded ?? 0;
    return Math.max(stored, urgesResistedToday);
  }, [dailyStats, urgesResistedToday]);

  // Persist today's summary strictly on-device & refresh Android Home Widget
  useEffect(() => {
    if (!ready) return;
    const todayKey = getTodayDateKey();
    const anyExceeded = categorySummaries.some((c) => c.isExceeded);
    const todayStat: DailyStat = {
      dateKey: todayKey,
      trackedMinutes: totalTrackedMinutesToday,
      reclaimedMinutes: reclaimedMinutesToday,
      stayedWithinLimits: !anyExceeded,
      interventionsHeeded: todayInterventionsHeeded,
    };
    void dbUpsertDailyStat(todayStat);
    void ScreenTimeBridge.updateWidgetSnapshot(
      reclaimedMinutesToday,
      totalTrackedMinutesToday,
      preferences.globalDifficulty,
      preferences.monitorEnabled
    );
  }, [
    ready,
    totalTrackedMinutesToday,
    reclaimedMinutesToday,
    categorySummaries,
    todayInterventionsHeeded,
    preferences.globalDifficulty,
    preferences.monitorEnabled,
  ]);

  const currentStreakDays = useMemo(() => {
    if (dailyStats.length === 0) return 1;
    let streak = 0;
    for (const stat of dailyStats) {
      if (stat.stayedWithinLimits) streak += 1;
      else break;
    }
    return Math.max(1, streak);
  }, [dailyStats]);

  const peakScrollWindow = useMemo(() => {
    const trackedPackages = new Set(apps.filter((a) => a.enabled).map((a) => a.packageName));
    return computePeakWindow(weeklyUsage.hourly, trackedPackages);
  }, [apps, weeklyUsage.hourly]);

  const milestoneProgress = useMemo(() => {
    return computeMilestoneProgress(dailyStats, reclaimedMinutesToday, getTodayDateKey());
  }, [dailyStats, reclaimedMinutesToday]);

  const openPaywall = useCallback((reason?: string) => {
    setPaywallReason(reason ?? null);
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallVisible(false);
    setPaywallReason(null);
  }, []);

  const updatePreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      void dbSavePreferences(next);
      return next;
    });
  }, []);

  const setGlobalDifficulty = useCallback(
    async (level: DifficultyLevel): Promise<boolean> => {
      if (level === 'hard' && !isPro) {
        openPaywall('Hard Mode (strict shield + edit cooldown) is included in Stillness Pro.');
        return false;
      }
      if (isHardModeLocked(preferences) && level !== 'hard') {
        return false;
      }
      await updatePreferences({ globalDifficulty: level });
      return true;
    },
    [isPro, preferences, openPaywall, updatePreferences]
  );

  const activateHardModeLock = useCallback(
    async (minutes?: number) => {
      const dur = minutes ?? preferences.hardModeCooldownMinutes;
      await updatePreferences({
        globalDifficulty: 'hard',
        hardModeLockUntilMs: Date.now() + dur * 60_000,
      });
    },
    [preferences.hardModeCooldownMinutes, updatePreferences]
  );

  const startFocusSession = useCallback(
    async (durationMinutes: number, label: string) => {
      await updatePreferences({
        focusSessionUntilMs: Date.now() + durationMinutes * 60_000,
        focusSessionDurationMinutes: durationMinutes,
        focusSessionLabel: label,
        monitorEnabled: true,
      });
      if (!monitorRunning) {
        const started = await ScreenTimeBridge.startMonitoringService();
        setMonitorRunning(started);
      }
    },
    [monitorRunning, updatePreferences]
  );

  const endFocusSession = useCallback(
    async (completed: boolean = false) => {
      await updatePreferences({
        focusSessionUntilMs: null,
        completedFocusSessions: completed
          ? preferences.completedFocusSessions + 1
          : preferences.completedFocusSessions,
      });
    },
    [preferences.completedFocusSessions, updatePreferences]
  );

  const saveCategory = useCallback(async (cat: CategoryRule) => {
    await dbUpsertCategory(cat);
    setCategories((prev) => {
      const idx = prev.findIndex((c) => c.id === cat.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = cat;
        return next;
      }
      return [...prev, cat];
    });
  }, []);

  const removeCategory = useCallback(async (id: string) => {
    await dbDeleteCategory(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setApps((prev) => prev.map((a) => (a.categoryId === id ? { ...a, categoryId: null } : a)));
  }, []);

  const saveAppRule = useCallback(async (rule: AppRule) => {
    await dbUpsertAppRule(rule);
    setApps((prev) => {
      const idx = prev.findIndex((a) => a.id === rule.id || a.packageName === rule.packageName);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = rule;
        return next;
      }
      return [...prev, rule].sort((a, b) => a.appName.localeCompare(b.appName));
    });
  }, []);

  const removeAppRule = useCallback(async (id: string) => {
    await dbDeleteAppRule(id);
    setApps((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const saveSchedule = useCallback(async (sched: TimeSchedule) => {
    await dbUpsertSchedule(sched);
    setSchedules((prev) => {
      const idx = prev.findIndex((s) => s.id === sched.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = sched;
        return next;
      }
      return [...prev, sched];
    });
  }, []);

  const removeSchedule = useCallback(async (id: string) => {
    await dbDeleteSchedule(id);
    setSchedules((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const saveQuote = useCallback(async (quote: QuoteItem) => {
    await dbAddQuote(quote);
    setQuotes((prev) => [...prev.filter((q) => q.id !== quote.id), quote]);
  }, []);

  const removeQuote = useCallback(async (id: string) => {
    await dbDeleteQuote(id);
    setQuotes((prev) => prev.filter((q) => q.id !== id));
  }, []);

  const saveSwap = useCallback(async (swap: SwapActivity) => {
    await dbAddSwap(swap);
    setSwaps((prev) => [...prev.filter((s) => s.id !== swap.id), swap]);
  }, []);

  const removeSwap = useCallback(async (id: string) => {
    await dbDeleteSwap(id);
    setSwaps((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const addCoachMessage = useCallback(async (msg: CoachMessage) => {
    await dbAppendCoachMessage(msg);
    setCoachMessages((prev) => [...prev, msg]);
  }, []);

  const clearCoachHistory = useCallback(async () => {
    await dbClearCoachMessages();
    setCoachMessages([]);
  }, []);

  const toggleMonitoringService = useCallback(
    async (enabled: boolean) => {
      await updatePreferences({ monitorEnabled: enabled });
      if (enabled) {
        const started = await ScreenTimeBridge.startMonitoringService();
        setMonitorRunning(started);
      } else {
        await ScreenTimeBridge.stopMonitoringService();
        setMonitorRunning(false);
      }
    },
    [updatePreferences]
  );

  const resetAllLocalData = useCallback(async () => {
    await ScreenTimeBridge.stopMonitoringService();
    await dbWipeAllLocalData();
    await hydrate();
    await refreshSystemState();
  }, [hydrate, refreshSystemState]);

  const value: StillnessContextValue = {
    ready,
    isPro,
    entitlementSource: entitlement.source,
    isNativeMonitorAvailable: hasNativeMonitorModule(),
    monitorRunning,
    hardModeLocked,
    preferences,
    categories,
    apps,
    schedules,
    quotes,
    swaps,
    dailyStats,
    coachMessages,
    installedApps,
    appIconsByPackage,
    usageSnapshots,
    weeklyUsage,
    categorySummaries,
    permissions,
    totalTrackedMinutesToday,
    reclaimedMinutesToday,
    effectiveBaselineMinutes,
    autoBaselineMinutes,
    urgesResistedToday: todayInterventionsHeeded,
    currentStreakDays,
    peakScrollWindow,
    milestoneProgress,
    paywallVisible,
    paywallReason,
    openPaywall,
    closePaywall,
    refreshSystemState,
    updatePreferences,
    setGlobalDifficulty,
    activateHardModeLock,
    startFocusSession,
    endFocusSession,
    saveCategory,
    removeCategory,
    saveAppRule,
    removeAppRule,
    saveSchedule,
    removeSchedule,
    saveQuote,
    removeQuote,
    saveSwap,
    removeSwap,
    addCoachMessage,
    clearCoachHistory,
    toggleMonitoringService,
    resetAllLocalData,
  };

  return <StillnessContext.Provider value={value}>{children}</StillnessContext.Provider>;
}

export function useStillness() {
  const ctx = useContext(StillnessContext);
  if (!ctx) {
    throw new Error('useStillness must be used inside StillnessProvider');
  }
  return ctx;
}
