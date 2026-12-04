import { FREE_TIER_LIMITS, UserPreferences } from '@/types/stillness';

/**
 * Anonymous, privacy-first entitlement & billing adapter.
 *
 * Ready for RevenueCat (`react-native-purchases`) drop-in when connecting
 * Google Play Billing / App Store In-App Purchases:
 * 1. `npx expo install react-native-purchases`
 * 2. Configure with your public Play Store / App Store SDK key using an anonymous App User ID
 * 3. Check `customerInfo.entitlements.active['pro']` inside `resolveEntitlements`
 */
export interface EntitlementSnapshot {
  isPro: boolean;
  source: 'dev_preview' | 'revenuecat' | 'free';
}

export interface RestoreResult {
  restored: boolean;
  message: string;
}

export const BillingAdapter = {
  isLiveStoreConfigured(): boolean {
    return false;
  },

  async restorePurchases(): Promise<RestoreResult> {
    return {
      restored: false,
      message:
        'Google Play / App Store billing activates once you connect your RevenueCat SDK key. Use Developer Pro Preview to test Pro features locally.',
    };
  },
};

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
