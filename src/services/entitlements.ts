import { FREE_TIER_LIMITS, UserPreferences } from '@/types/stillness';

/**
 * Anonymous, privacy-first entitlement helper.
 * Ready to plug in `react-native-purchases` (RevenueCat) with an anonymous App User ID
 * when you connect your Google Play / App Store billing keys.
 */
export interface EntitlementSnapshot {
  isPro: boolean;
  source: 'dev_preview' | 'revenuecat' | 'free';
}

export function resolveEntitlements(preferences: UserPreferences): EntitlementSnapshot {
  if (preferences.devProOverride) {
    return { isPro: true, source: 'dev_preview' };
  }
  return { isPro: false, source: 'free' };
}

export function canAddCategory(currentCount: number, isPro: boolean): boolean {
  return isPro || currentCount < FREE_TIER_LIMITS.maxCategories;
}

export function canAddTrackedApp(currentCount: number, isPro: boolean): boolean {
  return isPro || currentCount < FREE_TIER_LIMITS.maxApps;
}

export function canAddSchedule(currentCount: number, isPro: boolean): boolean {
  return isPro || currentCount < FREE_TIER_LIMITS.maxSchedules;
}
