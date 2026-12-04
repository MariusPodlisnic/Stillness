import { Platform } from 'react-native';

import { MOCK_POPULAR_APPS } from '@/db/seed';
import {
  AppUsageSnapshot,
  InstalledAppInfo,
  PermissionStatus,
  WeeklyUsagePayload,
} from '@/types/stillness';

/**
 * Compact rule bundle pushed to the native background monitor service
 * (Kotlin Foreground Service on Android; future DeviceActivityMonitor on iOS).
 */
export interface NativeMonitorConfig {
  enabled: boolean;
  globalDifficulty: 'easy' | 'medium' | 'hard';
  focusSessionUntilMs: number | null;
  focusSessionLabel: string;
  categories: {
    id: string;
    name: string;
    dailyLimitMinutes: number;
    effectiveDifficulty: 'easy' | 'medium' | 'hard';
    sessionCapMinutes: number | null;
    sessionCooldownMinutes: number;
    mindfulLaunchPause: boolean;
    enabled: boolean;
  }[];
  apps: {
    packageName: string;
    appName: string;
    categoryId: string | null;
    dailyLimitMinutes: number | null;
    enabled: boolean;
  }[];
  schedules: {
    id: string;
    name: string;
    startMinute: number;
    endMinute: number;
    daysOfWeek: number[];
    categoryIds: string[];
    difficulty: 'easy' | 'medium' | 'hard';
    enabled: boolean;
  }[];
  quotes: { text: string; author: string }[];
  swapIdeas: string[];
  theme: {
    background: string;
    surface: string;
    border: string;
    text: string;
    textMuted: string;
    primary: string;
    primarySoft: string;
    primaryText: string;
    surfaceSubtle: string;
  };
}

interface NativeStillnessMonitorModule {
  getPermissionStatus(): Promise<PermissionStatus>;
  openUsageAccessSettings(): Promise<void>;
  openOverlaySettings(): Promise<void>;
  openBatteryOptimizationSettings?: () => Promise<void>;
  openAppDetailsSettings?: () => Promise<void>;
  requestNotificationPermission(): Promise<boolean>;
  getInstalledApps(): Promise<InstalledAppInfo[]>;
  getTodayUsageStats(): Promise<AppUsageSnapshot[]>;
  getWeeklyUsageStats?: () => Promise<WeeklyUsagePayload>;
  syncMonitorConfig(configJson: string): Promise<boolean>;
  updateWidgetSnapshot?: (
    reclaimedMinutes: number,
    trackedMinutes: number,
    activeMode: string,
    guardActive: boolean
  ) => Promise<boolean>;
  startMonitoringService(): Promise<boolean>;
  stopMonitoringService(): Promise<boolean>;
  isMonitoringRunning(): Promise<boolean>;
  getTodayUrgesResisted?: () => Promise<number>;
  previewIntervention(difficulty: string, appName: string, quote: string, swapIdea: string): Promise<void>;
}

let cachedNativeModule: NativeStillnessMonitorModule | null | undefined;

function getNativeModule(): NativeStillnessMonitorModule | null {
  if (cachedNativeModule !== undefined) {
    return cachedNativeModule;
  }
  try {
    // Load the local Expo native module if running in a Custom Dev Client / native build
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cachedNativeModule = requireOptionalNativeModule('StillnessMonitor') ?? null;
  } catch {
    cachedNativeModule = null;
  }
  return cachedNativeModule ?? null;
}

export function hasNativeMonitorModule(): boolean {
  return getNativeModule() !== null;
}

export const ScreenTimeBridge = {
  async getPermissionStatus(): Promise<PermissionStatus> {
    const mod = getNativeModule();
    if (mod) {
      return mod.getPermissionStatus();
    }
    return {
      usageAccess: Platform.OS === 'web',
      overlayPermission: Platform.OS === 'web',
      notifications: Platform.OS === 'web',
      platformSupported: Platform.OS === 'android',
    };
  },

  async openUsageAccessSettings(): Promise<void> {
    const mod = getNativeModule();
    if (mod) {
      await mod.openUsageAccessSettings();
    }
  },

  async openOverlaySettings(): Promise<void> {
    const mod = getNativeModule();
    if (mod) {
      await mod.openOverlaySettings();
    }
  },

  async openBatteryOptimizationSettings(): Promise<void> {
    const mod = getNativeModule();
    if (mod && typeof mod.openBatteryOptimizationSettings === 'function') {
      await mod.openBatteryOptimizationSettings();
    }
  },

  async openAppDetailsSettings(): Promise<void> {
    const mod = getNativeModule();
    if (mod && typeof mod.openAppDetailsSettings === 'function') {
      await mod.openAppDetailsSettings();
    }
  },

  async updateWidgetSnapshot(
    reclaimedMinutes: number,
    trackedMinutes: number,
    activeMode: string,
    guardActive: boolean
  ): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod || typeof mod.updateWidgetSnapshot !== 'function') return false;
    try {
      return await mod.updateWidgetSnapshot(
        reclaimedMinutes,
        trackedMinutes,
        activeMode,
        guardActive
      );
    } catch {
      return false;
    }
  },

  async requestNotificationPermission(): Promise<boolean> {
    const mod = getNativeModule();
    if (mod) {
      return mod.requestNotificationPermission();
    }
    return false;
  },

  async getInstalledApps(): Promise<InstalledAppInfo[]> {
    const mod = getNativeModule();
    if (mod) {
      try {
        const apps = await mod.getInstalledApps();
        if (apps.length > 0) return apps;
      } catch {
        // Fall back to curated catalog if unavailable
      }
    }
    return MOCK_POPULAR_APPS;
  },

  async getTodayUsageStats(): Promise<AppUsageSnapshot[]> {
    const mod = getNativeModule();
    if (mod) {
      try {
        return await mod.getTodayUsageStats();
      } catch {
        return [];
      }
    }
    // Simulated local usage on Web / Expo Go preview (no network, purely local UI preview)
    const now = Date.now();
    return [
      { packageName: 'com.instagram.android', usedMinutesToday: 24, lastUsedTimestamp: now - 300_000 },
      { packageName: 'com.zhiliaoapp.musically', usedMinutesToday: 18, lastUsedTimestamp: now - 900_000 },
      { packageName: 'com.google.android.youtube', usedMinutesToday: 12, lastUsedTimestamp: now - 1_800_000 },
      { packageName: 'com.supercell.clashroyale', usedMinutesToday: 15, lastUsedTimestamp: now - 3_600_000 },
    ];
  },

  async getWeeklyUsageStats(): Promise<WeeklyUsagePayload> {
    const mod = getNativeModule();
    if (mod && typeof mod.getWeeklyUsageStats === 'function') {
      try {
        return await mod.getWeeklyUsageStats();
      } catch {
        return { daily: [], hourly: [] };
      }
    }
    return { daily: [], hourly: [] };
  },

  async syncMonitorConfig(config: NativeMonitorConfig): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod) return false;
    return mod.syncMonitorConfig(JSON.stringify(config));
  },

  async startMonitoringService(): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod) return false;
    return mod.startMonitoringService();
  },

  async stopMonitoringService(): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod) return false;
    return mod.stopMonitoringService();
  },

  async isMonitoringRunning(): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod) return false;
    return mod.isMonitoringRunning();
  },

  async getTodayUrgesResisted(): Promise<number> {
    const mod = getNativeModule();
    if (!mod || typeof mod.getTodayUrgesResisted !== 'function') return 0;
    try {
      return await mod.getTodayUrgesResisted();
    } catch {
      return 0;
    }
  },

  async previewIntervention(
    difficulty: 'easy' | 'medium' | 'hard',
    appName: string,
    quote: string,
    swapIdea: string
  ): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod) return false;
    await mod.previewIntervention(difficulty, appName, quote, swapIdea);
    return true;
  },
};
