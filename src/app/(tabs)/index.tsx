import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  AlertCircle,
  ChevronRight,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react-native';

import { AppPickerModal } from '@/components/cozy/AppPickerModal';
import { CategoryDetailModal } from '@/components/cozy/CategoryDetailModal';
import {
  CozyButton,
  CozyCard,
  CozyProgressBar,
  CozyScreen,
  SectionHeader,
} from '@/components/cozy/CozyPrimitives';
import { InterventionPreviewModal } from '@/components/cozy/InterventionPreviewModal';
import { useStillness } from '@/context/StillnessContext';
import { canAddTrackedApp } from '@/services/entitlements';
import {
  formatDurationCompact,
  getHardModeLockRemainingMinutes,
} from '@/services/ruleEngine';
import { ScreenTimeBridge } from '@/services/screenTimeBridge';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { DifficultyLevel } from '@/types/stillness';

const PACE_LABELS: { id: DifficultyLevel; label: string; hint: string }[] = [
  { id: 'easy', label: 'Easy', hint: 'Gentle notification' },
  { id: 'medium', label: 'Medium', hint: '10s breathing pause' },
  { id: 'hard', label: 'Hard', hint: 'Strict lock' },
];

export default function HomeScreen() {
  const router = useRouter();
  const { palette } = useCozyTheme();
  const {
    isPro,
    preferences,
    apps,
    categorySummaries,
    quotes,
    swaps,
    totalTrackedMinutesToday,
    urgesResistedToday,
    isNativeMonitorAvailable,
    permissions,
    hardModeLocked,
    setGlobalDifficulty,
    toggleMonitoringService,
    refreshSystemState,
    openPaywall,
  } = useStillness();

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerCategoryId, setPickerCategoryId] = useState<string | undefined>(undefined);

  const filteredQuotes = useMemo(() => {
    const match = quotes.filter((q) => {
      if (preferences.quoteTone === 'custom') return q.isCustom;
      return q.tone === preferences.quoteTone || q.isCustom;
    });
    return match.length > 0 ? match : quotes;
  }, [quotes, preferences.quoteTone]);

  const activeQuote = filteredQuotes[quoteIdx % Math.max(1, filteredQuotes.length)] ?? {
    text: 'Protect your quiet minutes—they shape your whole day.',
    author: 'Stillness',
  };

  const activeSwap =
    swaps[quoteIdx % Math.max(1, swaps.length)]?.title ??
    'Step away for a glass of water and 5 slow breaths.';

  const needsSetup =
    permissions.platformSupported && (!permissions.usageAccess || !permissions.overlayPermission);

  const activePaceHint =
    PACE_LABELS.find((p) => p.id === preferences.globalDifficulty)?.hint ?? '';

  const handleSelectPace = async (level: DifficultyLevel) => {
    if (hardModeLocked && level !== 'hard') {
      const left = getHardModeLockRemainingMinutes(preferences);
      Alert.alert('Locked', `Hard Mode lock has ${left}m left.`);
      return;
    }
    void Haptics.selectionAsync();
    await setGlobalDifficulty(level);
  };

  const handleOpenPicker = (catId?: string) => {
    if (!canAddTrackedApp(apps.length, isPro)) {
      openPaywall('Block unlimited apps with Stillness Pro.');
      return;
    }
    setPickerCategoryId(catId);
    setPickerVisible(true);
  };

  const handlePreviewShield = async () => {
    if (isNativeMonitorAvailable && permissions.overlayPermission) {
      const ok = await ScreenTimeBridge.previewIntervention(
        preferences.globalDifficulty,
        'Instagram',
        activeQuote.text,
        activeSwap
      );
      if (ok) return;
    }
    setPreviewVisible(true);
  };

  return (
    <CozyScreen>
      {/* Clean Header with Shield Toggle */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.brand, { color: palette.text }]}>Stillness</Text>
          <Text style={[styles.tagline, { color: palette.textMuted }]}>
            {preferences.monitorEnabled ? 'Blocking active · 100% private' : 'Blocking paused'}
          </Text>
        </View>
        <Switch
          value={preferences.monitorEnabled}
          trackColor={{ false: palette.border, true: palette.primary }}
          thumbColor={palette.surfaceElevated}
          onValueChange={(v) => void toggleMonitoringService(v)}
        />
      </View>

      {/* Missing Permissions Nudge (only shown when needed) */}
      {needsSetup ? (
        <Pressable onPress={() => router.push('/(tabs)/settings')}>
          <CozyCard style={[styles.alertCard, { backgroundColor: palette.warningSoft }]}>
            <AlertCircle size={18} color={palette.warning} />
            <Text style={[styles.alertText, { color: palette.text }]}>
              Finish Android permissions in Settings so blocking works in the background.
            </Text>
            <ChevronRight size={16} color={palette.textMuted} />
          </CozyCard>
        </Pressable>
      ) : null}

      {/* Simple Summary + Pace Selector */}
      <CozyCard elevated style={{ gap: 16 }}>
        <View style={styles.summaryRow}>
          <View style={styles.statCol}>
            <Text style={[styles.statBig, { color: palette.text }]}>
              {formatDurationCompact(totalTrackedMinutesToday)}
            </Text>
            <Text style={[styles.statLabel, { color: palette.textMuted }]}>used today</Text>
          </View>
          <View style={[styles.vDivider, { backgroundColor: palette.border }]} />
          <View style={styles.statCol}>
            <Text style={[styles.statBig, { color: palette.primary }]}>
              {urgesResistedToday}
            </Text>
            <Text style={[styles.statLabel, { color: palette.textMuted }]}>urges resisted</Text>
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <View style={styles.paceRow}>
            {PACE_LABELS.map((item) => {
              const active = preferences.globalDifficulty === item.id;
              const lockedPro = item.id === 'hard' && !isPro;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => void handleSelectPace(item.id)}
                  style={[
                    styles.paceBtn,
                    { backgroundColor: active ? palette.primary : palette.surfaceSubtle },
                  ]}
                >
                  <View style={styles.paceInner}>
                    {lockedPro ? (
                      <Lock
                        size={11}
                        color={active ? palette.primaryText : palette.textMuted}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.paceText,
                        { color: active ? palette.primaryText : palette.text },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.paceHint, { color: palette.textMuted }]}>
            {activePaceHint} when a limit is reached
          </Text>
        </View>
      </CozyCard>

      {/* Blocked Apps & Daily Budgets */}
      <SectionHeader
        title="Blocked Apps"
        subtitle="Tap a category for stats & limits"
        action={
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Pressable
              onPress={() => void refreshSystemState()}
              style={[styles.iconBtn, { backgroundColor: palette.surfaceSubtle }]}
            >
              <RefreshCw size={15} color={palette.textSecondary} />
            </Pressable>
            <CozyButton
              label="Add Apps"
              compact
              icon={<Plus size={14} color={palette.primaryText} />}
              onPress={() => handleOpenPicker()}
            />
          </View>
        }
      />

      <View style={{ gap: Spacing.sm }}>
        {categorySummaries.map((summary) => (
          <Pressable
            key={summary.category.id}
            onPress={() => {
              void Haptics.selectionAsync();
              setSelectedCategoryId(summary.category.id);
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.86 : 1 })}
          >
            <CozyCard style={{ gap: 10, paddingVertical: 16 }}>
              <View style={styles.catTop}>
                <View style={styles.catLeft}>
                  <View style={[styles.catDot, { backgroundColor: summary.category.color }]} />
                  <Text style={[styles.catName, { color: palette.text }]}>
                    {summary.category.name}
                  </Text>
                </View>
                <View style={styles.catRight}>
                  <Text
                    style={[
                      styles.catUsage,
                      { color: summary.isExceeded ? palette.danger : palette.textSecondary },
                    ]}
                  >
                    {formatDurationCompact(summary.usedMinutes)} /{' '}
                    {formatDurationCompact(summary.limitMinutes)}
                  </Text>
                  <ChevronRight size={16} color={palette.textMuted} />
                </View>
              </View>

              <CozyProgressBar
                progress={summary.ratio}
                color={summary.isExceeded ? palette.danger : summary.category.color}
              />

              <Text style={[styles.catApps, { color: palette.textMuted }]} numberOfLines={1}>
                {summary.apps.length === 0
                  ? 'Tap to add apps'
                  : summary.apps.map((a) => a.rule.appName).join(', ')}
              </Text>
            </CozyCard>
          </Pressable>
        ))}
      </View>

      {/* Daily Motivational Quote */}
      <SectionHeader
        title="Daily Quote"
        action={
          <Pressable onPress={() => void handlePreviewShield()}>
            <View style={styles.previewLink}>
              <Shield size={13} color={palette.primary} />
              <Text style={[styles.previewText, { color: palette.primary }]}>Test Shield</Text>
            </View>
          </Pressable>
        }
      />
      <Pressable onPress={() => setQuoteIdx((i) => i + 1)}>
        <CozyCard style={{ gap: 10 }}>
          <Text style={[styles.quoteText, { color: palette.text }]}>“{activeQuote.text}”</Text>
          <View style={styles.quoteFooter}>
            <Text style={[styles.quoteAuthor, { color: palette.textMuted }]}>
              — {activeQuote.author}
            </Text>
            <Text style={[styles.tapHint, { color: palette.textMuted }]}>Tap for next</Text>
          </View>
        </CozyCard>
      </Pressable>

      {/* Quick Coach Shortcut */}
      <CozyButton
        label="Bored? Ask Stillness Coach for an offline idea"
        variant="secondary"
        icon={<Sparkles size={15} color={palette.accent} />}
        onPress={() => router.push('/(tabs)/coach')}
      />

      <AppPickerModal
        visible={pickerVisible}
        initialCategoryId={pickerCategoryId}
        onClose={() => setPickerVisible(false)}
      />

      <CategoryDetailModal
        categoryId={selectedCategoryId}
        onClose={() => setSelectedCategoryId(null)}
        onAddApps={(catId) => handleOpenPicker(catId)}
      />

      <InterventionPreviewModal
        visible={previewVisible}
        difficulty={preferences.globalDifficulty}
        appName="Instagram"
        quoteText={activeQuote.text}
        quoteAuthor={activeQuote.author}
        swapIdea={activeSwap}
        onClose={() => setPreviewVisible(false)}
      />
    </CozyScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 13,
    marginTop: 2,
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  alertText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statBig: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  vDivider: {
    width: 1,
    height: 36,
  },
  paceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  paceBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  paceInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  paceText: {
    fontSize: 14,
    fontWeight: '700',
  },
  paceHint: {
    fontSize: 12,
    textAlign: 'center',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  catName: {
    fontSize: 16,
    fontWeight: '700',
  },
  catRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  catUsage: {
    fontSize: 14,
    fontWeight: '600',
  },
  catApps: {
    fontSize: 12,
  },
  previewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  previewText: {
    fontSize: 13,
    fontWeight: '600',
  },
  quoteText: {
    fontSize: 17,
    lineHeight: 26,
    fontWeight: '500',
  },
  quoteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quoteAuthor: {
    fontSize: 13,
    fontWeight: '600',
  },
  tapHint: {
    fontSize: 12,
  },
});
