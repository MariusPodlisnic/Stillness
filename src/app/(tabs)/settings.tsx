import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BatteryCharging,
  CheckCircle2,
  Lock,
  Minus,
  Palette,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Wifi,
} from 'lucide-react-native';

import {
  CozyBadge,
  CozyButton,
  CozyCard,
  CozyScreen,
  SectionHeader,
} from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { AICoachService, CoachHealthResult } from '@/services/aiCoach';
import { BillingAdapter } from '@/services/entitlements';
import { formatDurationCompact } from '@/services/ruleEngine';
import { ScreenTimeBridge } from '@/services/screenTimeBridge';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { PALETTES, Radii } from '@/theme/tokens';
import { CozyThemeId, QuoteTone } from '@/types/stillness';

const THEME_OPTIONS: { id: CozyThemeId; label: string; swatch: string; isPro: boolean }[] = [
  { id: 'system', label: 'System Auto', swatch: '#8B8177', isPro: false },
  { id: 'linen', label: 'Warm Linen', swatch: PALETTES.linen.background, isPro: false },
  { id: 'hearth', label: 'Hearth Charcoal', swatch: PALETTES.hearth.background, isPro: false },
  { id: 'sage', label: 'Sage Mist', swatch: PALETTES.sage.background, isPro: true },
  { id: 'dusk', label: 'Amber Dusk', swatch: PALETTES.dusk.background, isPro: true },
];

const QUOTE_TONES: { id: QuoteTone; label: string }[] = [
  { id: 'warm', label: 'Warm' },
  { id: 'stoic', label: 'Stoic' },
  { id: 'playful', label: 'Playful' },
  { id: 'custom', label: 'My Notes' },
];

export default function SettingsScreen() {
  const { palette } = useCozyTheme();
  const {
    isPro,
    preferences,
    permissions,
    quotes,
    swaps,
    effectiveBaselineMinutes,
    autoBaselineMinutes,
    updatePreferences,
    saveQuote,
    removeQuote,
    saveSwap,
    removeSwap,
    refreshSystemState,
    openPaywall,
    resetAllLocalData,
  } = useStillness();

  const [customQuoteInput, setCustomQuoteInput] = useState('');
  const [customSwapInput, setCustomSwapInput] = useState('');
  const [workerUrlDraft, setWorkerUrlDraft] = useState(preferences.coachWorkerUrl);
  const [testingWorker, setTestingWorker] = useState(false);
  const [workerHealth, setWorkerHealth] = useState<CoachHealthResult | null>(null);

  const customQuotes = quotes.filter((q) => q.isCustom);
  const customSwaps = swaps.filter((s) => s.isCustom);
  const manufacturerLower = (permissions.deviceManufacturer ?? '').toLowerCase();
  const isXiaomiFamily =
    manufacturerLower.includes('xiaomi') ||
    manufacturerLower.includes('poco') ||
    manufacturerLower.includes('redmi');

  const handleTestWorker = async () => {
    setTestingWorker(true);
    try {
      await updatePreferences({ coachWorkerUrl: workerUrlDraft.trim() });
      const res = await AICoachService.testConnection(workerUrlDraft.trim());
      setWorkerHealth(res);
    } finally {
      setTestingWorker(false);
    }
  };

  const handleRestorePurchases = async () => {
    const res = await BillingAdapter.restorePurchases();
    Alert.alert('Restore Purchases', res.message);
  };

  const handleSelectTheme = async (id: CozyThemeId, requiresPro: boolean) => {
    if (requiresPro && !isPro) {
      openPaywall('Unlock Sage Mist & Amber Dusk cozy themes with Stillness Pro.');
      return;
    }
    await updatePreferences({ themeId: id });
  };

  const handleAddCustomQuote = async () => {
    if (!isPro && customQuotes.length >= 2) {
      openPaywall('Save unlimited personal quotes with Stillness Pro.');
      return;
    }
    const trimmed = customQuoteInput.trim();
    if (!trimmed) return;
    await saveQuote({
      id: `q-custom-${Date.now()}`,
      text: trimmed,
      author: 'Future You',
      tone: 'custom',
      isCustom: true,
    });
    setCustomQuoteInput('');
  };

  const handleAddCustomSwap = async () => {
    const trimmed = customSwapInput.trim();
    if (!trimmed) return;
    await saveSwap({
      id: `swap-custom-${Date.now()}`,
      title: trimmed,
      durationMinutes: 10,
      moods: ['bored', 'restless', 'stressed'],
      isCustom: true,
    });
    setCustomSwapInput('');
  };

  const confirmReset = () => {
    Alert.alert(
      'Erase all local data?',
      'Since Stillness stores everything strictly on your phone, this permanently resets your rules, custom quotes, and streaks.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Device Data',
          style: 'destructive',
          onPress: () => void resetAllLocalData(),
        },
      ]
    );
  };

  return (
    <CozyScreen>
      <Text style={[styles.screenTitle, { color: palette.text }]}>Settings</Text>

      {/* Pro Status Card */}
      <CozyCard elevated style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color={palette.accent} />
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              {isPro ? 'Stillness Pro Active' : 'Stillness Free Plan'}
            </Text>
          </View>
          <CozyBadge label={isPro ? 'Pro' : 'Free'} tone={isPro ? 'primary' : 'neutral'} />
        </View>
        <Text style={[styles.helperText, { color: palette.textSecondary }]}>
          {isPro
            ? 'Hard Mode, AI Discipline Coach, unlimited categories & cozy themes are unlocked.'
            : 'Upgrade anytime for Hard Mode, AI Coach, unlimited limits & cozy themes.'}
        </Text>
        {!isPro ? (
          <View style={styles.rowBetween}>
            <CozyButton
              label="Explore Stillness Pro"
              variant="accent"
              onPress={() => openPaywall()}
              style={{ flex: 1 }}
            />
            <CozyButton
              label="Restore"
              variant="ghost"
              compact
              onPress={() => void handleRestorePurchases()}
            />
          </View>
        ) : null}

        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.labelMedium, { color: palette.text }]}>
              Developer Pro Preview
            </Text>
            <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
              Toggle Free vs. Pro locally while testing
            </Text>
          </View>
          <Switch
            value={preferences.devProOverride}
            trackColor={{ false: palette.border, true: palette.primary }}
            thumbColor={palette.surfaceElevated}
            onValueChange={(v) => void updatePreferences({ devProOverride: v })}
          />
        </View>
      </CozyCard>

      {/* Daily Reclaimed Baseline Calibration */}
      <SectionHeader
        title="Time Reclaimed Baseline"
        subtitle="Used to measure how much scrolling time you save each day"
      />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.labelMedium, { color: palette.text }]}>
              {preferences.customBaselineMinutes === null
                ? `Auto-calibrated (${formatDurationCompact(autoBaselineMinutes)}/day)`
                : `Custom baseline (${formatDurationCompact(effectiveBaselineMinutes)}/day)`}
            </Text>
            <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
              {preferences.customBaselineMinutes === null
                ? 'Calculated automatically from your past 6-day tracked average'
                : 'Manual daily average before using Stillness'}
            </Text>
          </View>
          <CozyButton
            label={preferences.customBaselineMinutes === null ? 'Auto' : 'Use Auto'}
            variant={preferences.customBaselineMinutes === null ? 'primary' : 'secondary'}
            compact
            onPress={() => void updatePreferences({ customBaselineMinutes: null })}
          />
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>Adjust manually</Text>
          <View style={styles.stepper}>
            <Pressable
              onPress={() =>
                void updatePreferences({
                  customBaselineMinutes: Math.max(30, effectiveBaselineMinutes - 15),
                })
              }
              style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
            >
              <Minus size={14} color={palette.text} />
            </Pressable>
            <Text style={[styles.stepValue, { color: palette.text }]}>
              {formatDurationCompact(effectiveBaselineMinutes)}
            </Text>
            <Pressable
              onPress={() =>
                void updatePreferences({
                  customBaselineMinutes: Math.min(480, effectiveBaselineMinutes + 15),
                })
              }
              style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
            >
              <Plus size={14} color={palette.text} />
            </Pressable>
          </View>
        </View>
      </CozyCard>

      {/* Cozy Themes */}
      <SectionHeader title="Cozy Theme" subtitle="Choose the atmosphere that feels calmest" />
      <CozyCard style={{ gap: 10 }}>
        <View style={styles.themeGrid}>
          {THEME_OPTIONS.map((t) => {
            const selected = preferences.themeId === t.id;
            const locked = t.isPro && !isPro;
            return (
              <Pressable
                key={t.id}
                onPress={() => void handleSelectTheme(t.id, t.isPro)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: selected ? palette.primarySoft : palette.surfaceSubtle,
                    borderColor: selected ? palette.primary : palette.border,
                  },
                ]}
              >
                <View style={[styles.swatch, { backgroundColor: t.swatch, borderColor: palette.border }]} />
                <Text style={[styles.themeLabel, { color: palette.text }]}>{t.label}</Text>
                {locked ? <Lock size={12} color={palette.accent} /> : null}
                {selected ? <Palette size={13} color={palette.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </CozyCard>

      {/* Quotes & Tone */}
      <SectionHeader
        title="Motivational Quotes"
        subtitle="Shown on notifications & cozy pause shields"
      />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.chipWrap}>
          {QUOTE_TONES.map((tone) => {
            const active = preferences.quoteTone === tone.id;
            return (
              <Pressable
                key={tone.id}
                onPress={() => void updatePreferences({ quoteTone: tone.id })}
                style={[
                  styles.toneBtn,
                  { backgroundColor: active ? palette.primary : palette.surfaceSubtle },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primaryText : palette.text,
                    fontSize: 13,
                    fontWeight: '600',
                  }}
                >
                  {tone.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.inputRow}>
          <TextInput
            placeholder="Write a personal note to future you..."
            placeholderTextColor={palette.textMuted}
            value={customQuoteInput}
            onChangeText={setCustomQuoteInput}
            style={[
              styles.inlineInput,
              { backgroundColor: palette.surfaceSubtle, color: palette.text, borderColor: palette.border },
            ]}
          />
          <Pressable
            onPress={() => void handleAddCustomQuote()}
            style={[styles.squareBtn, { backgroundColor: palette.primary }]}
          >
            <Plus size={18} color={palette.primaryText} />
          </Pressable>
        </View>

        {customQuotes.map((q) => (
          <View key={q.id} style={styles.listRow}>
            <Text style={[styles.listText, { color: palette.textSecondary }]}>“{q.text}”</Text>
            <Pressable onPress={() => void removeQuote(q.id)}>
              <Trash2 size={15} color={palette.textMuted} />
            </Pressable>
          </View>
        ))}
      </CozyCard>

      {/* Personal Offline Swaps */}
      <SectionHeader
        title="Personal Swap Menu"
        subtitle="Alternatives displayed when an app hits its limit"
      />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.inputRow}>
          <TextInput
            placeholder="e.g., Practice guitar for 10 min"
            placeholderTextColor={palette.textMuted}
            value={customSwapInput}
            onChangeText={setCustomSwapInput}
            style={[
              styles.inlineInput,
              { backgroundColor: palette.surfaceSubtle, color: palette.text, borderColor: palette.border },
            ]}
          />
          <Pressable
            onPress={() => void handleAddCustomSwap()}
            style={[styles.squareBtn, { backgroundColor: palette.primary }]}
          >
            <Plus size={18} color={palette.primaryText} />
          </Pressable>
        </View>
        {customSwaps.map((s) => (
          <View key={s.id} style={styles.listRow}>
            <Text style={[styles.listText, { color: palette.textSecondary }]}>• {s.title}</Text>
            <Pressable onPress={() => void removeSwap(s.id)}>
              <Trash2 size={15} color={palette.textMuted} />
            </Pressable>
          </View>
        ))}
      </CozyCard>

      {/* Android Permissions */}
      <SectionHeader title="Android System Permissions" subtitle="Required for background tracking" />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <Text style={[styles.labelMedium, { color: palette.text }]}>Usage Access</Text>
          {permissions.usageAccess ? (
            <CheckCircle2 size={18} color={palette.primary} />
          ) : (
            <CozyButton
              label="Grant"
              variant="secondary"
              compact
              onPress={async () => {
                await ScreenTimeBridge.openUsageAccessSettings();
                await refreshSystemState();
              }}
            />
          )}
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.labelMedium, { color: palette.text }]}>Display Over Other Apps</Text>
          {permissions.overlayPermission ? (
            <CheckCircle2 size={18} color={palette.primary} />
          ) : (
            <CozyButton
              label="Grant"
              variant="secondary"
              compact
              onPress={async () => {
                await ScreenTimeBridge.openOverlaySettings();
                await refreshSystemState();
              }}
            />
          )}
        </View>
        <View style={styles.rowBetween}>
          <Text style={[styles.labelMedium, { color: palette.text }]}>Notifications</Text>
          {permissions.notifications ? (
            <CheckCircle2 size={18} color={palette.primary} />
          ) : (
            <CozyButton
              label="Allow"
              variant="secondary"
              compact
              onPress={async () => {
                await ScreenTimeBridge.requestNotificationPermission();
                await refreshSystemState();
              }}
            />
          )}
        </View>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.labelMedium, { color: palette.text }]}>Battery Unrestricted</Text>
            <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
              Prevents Android from sleeping the background guard
            </Text>
          </View>
          {permissions.batteryUnrestricted ? (
            <CheckCircle2 size={18} color={palette.primary} />
          ) : (
            <CozyButton
              label="Allow"
              variant="secondary"
              compact
              icon={<BatteryCharging size={14} color={palette.text} />}
              onPress={async () => {
                await ScreenTimeBridge.openBatteryOptimizationSettings();
                await refreshSystemState();
              }}
            />
          )}
        </View>
      </CozyCard>

      {/* POCO / Xiaomi HyperOS Reliability & Home Widget Helper */}
      <SectionHeader
        title={isXiaomiFamily ? 'POCO / HyperOS Setup Helper' : 'Background & Widget Tips'}
        subtitle="Keep the Cozy Shield & Home Widget running smoothly"
      />
      <CozyCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Smartphone size={17} color={palette.accent} />
          <Text style={[styles.labelMedium, { color: palette.text }]}>
            {isXiaomiFamily
              ? 'Recommended for HyperOS / MIUI phones'
              : 'Extra Android Reliability & Widget'}
          </Text>
        </View>
        <Text style={[styles.helperText, { color: palette.textSecondary }]}>
          • Open App Info → Other permissions → enable “Display pop-up windows while running in the
          background” & Autostart.{'\n'}
          • Long-press your home screen → Widgets → add “Stillness · Daily Calm” to see reclaimed
          time at a glance.
        </Text>
        <CozyButton
          label="Open Stillness App Info"
          variant="secondary"
          compact
          onPress={() => void ScreenTimeBridge.openAppDetailsSettings()}
        />
      </CozyCard>

      {/* Optional Gemini Proxy Endpoint */}
      <SectionHeader
        title="AI Coach Proxy (Optional)"
        subtitle="Leave blank for 100% offline coach, or paste your Cloudflare Worker URL"
      />
      <CozyCard style={{ gap: 10 }}>
        <TextInput
          placeholder="https://stillness-coach-worker.your-subdomain.workers.dev"
          placeholderTextColor={palette.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={workerUrlDraft}
          onChangeText={setWorkerUrlDraft}
          style={[
            styles.inlineInput,
            { backgroundColor: palette.surfaceSubtle, color: palette.text, borderColor: palette.border },
          ]}
        />
        <View style={styles.rowBetween}>
          <CozyButton
            label="Save Endpoint"
            variant="secondary"
            compact
            onPress={() => void updatePreferences({ coachWorkerUrl: workerUrlDraft.trim() })}
            style={{ flex: 1 }}
          />
          <CozyButton
            label={testingWorker ? 'Testing...' : 'Test Connection'}
            variant="primary"
            compact
            disabled={testingWorker}
            icon={<Wifi size={13} color={palette.primaryText} />}
            onPress={() => void handleTestWorker()}
            style={{ flex: 1 }}
          />
        </View>
        {workerHealth ? (
          <View
            style={[
              styles.healthBanner,
              {
                backgroundColor: workerHealth.ok ? palette.primarySoft : palette.warningSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.healthText,
                { color: workerHealth.ok ? palette.primary : palette.warning },
              ]}
            >
              {workerHealth.message}
            </Text>
          </View>
        ) : null}
      </CozyCard>

      {/* Privacy & Data Ownership */}
      <CozyCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={18} color={palette.primary} />
          <Text style={[styles.cardTitle, { color: palette.text }]}>100% On-Device Privacy</Text>
        </View>
        <Text style={[styles.helperText, { color: palette.textSecondary }]}>
          Stillness has no analytics SDK, no advertising IDs, and no cloud usage database. Your
          rules, limits, and time statistics live exclusively inside local SQLite on your phone.
        </Text>
        <CozyButton
          label="Erase All Local Data"
          variant="danger"
          compact
          onPress={confirmReset}
        />
      </CozyCard>
    </CozyScreen>
  );
}

const styles = StyleSheet.create({
  screenTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 20,
  },
  divider: {
    height: 1,
    width: '100%',
  },
  labelMedium: {
    fontSize: 14,
    fontWeight: '600',
  },
  labelSmall: {
    fontSize: 12,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  themeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  themeLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toneBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  inlineInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  squareBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  listText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  healthBanner: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.md,
  },
  healthText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 56,
    textAlign: 'center',
  },
});
