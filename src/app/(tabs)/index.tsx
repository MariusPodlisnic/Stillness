import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  Award,
  ChevronRight,
  Clock,
  Flame,
  Moon,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react-native';

import { BreathingOrb } from '@/components/cozy/BreathingOrb';
import { CategoryDetailModal } from '@/components/cozy/CategoryDetailModal';
import { FocusSessionCard } from '@/components/cozy/FocusSessionCard';
import {
  CozyBadge,
  CozyButton,
  CozyCard,
  CozyProgressBar,
  CozyScreen,
  DifficultyBadge,
  SectionHeader,
} from '@/components/cozy/CozyPrimitives';
import { InterventionPreviewModal } from '@/components/cozy/InterventionPreviewModal';
import { useStillness } from '@/context/StillnessContext';
import {
  formatDurationCompact,
  formatMinutesToClock,
  isScheduleActiveNow,
} from '@/services/ruleEngine';
import { ScreenTimeBridge } from '@/services/screenTimeBridge';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Spacing } from '@/theme/tokens';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const router = useRouter();
  const { palette } = useCozyTheme();
  const {
    preferences,
    categorySummaries,
    schedules,
    quotes,
    swaps,
    totalTrackedMinutesToday,
    reclaimedMinutesToday,
    effectiveBaselineMinutes,
    urgesResistedToday,
    currentStreakDays,
    peakScrollWindow,
    milestoneProgress,
    monitorRunning,
    isNativeMonitorAvailable,
    permissions,
    toggleMonitoringService,
    refreshSystemState,
  } = useStillness();

  const [quoteIdx, setQuoteIdx] = useState(0);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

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

  const activeSchedules = useMemo(
    () => schedules.filter((s) => isScheduleActiveNow(s)),
    [schedules]
  );

  const handleTestShield = async () => {
    // If running on a real Android native build with overlay permission, trigger real native shield too!
    if (isNativeMonitorAvailable && permissions.overlayPermission) {
      const triggered = await ScreenTimeBridge.previewIntervention(
        preferences.globalDifficulty,
        'Instagram',
        activeQuote.text,
        activeSwap
      );
      if (triggered) return;
    }
    setPreviewVisible(true);
  };

  return (
    <CozyScreen>
      {/* Top Greeting & Status */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.greeting, { color: palette.textMuted }]}>{getGreeting()}</Text>
          <Text style={[styles.title, { color: palette.text }]}>Stillness</Text>
        </View>
        <DifficultyBadge level={preferences.globalDifficulty} />
      </View>

      {/* Privacy + Background Guard Status Pill */}
      <CozyCard style={styles.statusStrip}>
        <View style={styles.statusLeft}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor:
                  preferences.monitorEnabled && (monitorRunning || !isNativeMonitorAvailable)
                    ? palette.primary
                    : palette.warning,
              },
            ]}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusTitle, { color: palette.text }]}>
              {preferences.monitorEnabled
                ? isNativeMonitorAvailable
                  ? monitorRunning
                    ? 'Background Guard Active'
                    : 'Guard Ready · Tap Start'
                  : 'Local Preview Mode'
                : 'Background Guard Paused'}
            </Text>
            <Text style={[styles.statusSub, { color: palette.textMuted }]}>
              100% on-device · zero usage data leaves your phone
            </Text>
          </View>
        </View>
        <CozyButton
          label={preferences.monitorEnabled ? 'Pause' : 'Resume'}
          variant={preferences.monitorEnabled ? 'secondary' : 'primary'}
          compact
          onPress={() => void toggleMonitoringService(!preferences.monitorEnabled)}
        />
      </CozyCard>

      {/* Time Reclaimed Hero */}
      <CozyCard elevated style={styles.heroCard}>
        <View style={styles.heroTop}>
          <BreathingOrb
            size={128}
            label={formatDurationCompact(reclaimedMinutesToday)}
            sublabel="reclaimed today"
          />
          <View style={styles.heroStats}>
            <View style={styles.metricBlock}>
              <Text style={[styles.metricLabel, { color: palette.textMuted }]}>Tracked Today</Text>
              <Text style={[styles.metricValue, { color: palette.text }]}>
                {formatDurationCompact(totalTrackedMinutesToday)}
              </Text>
              <Text style={[styles.metricSub, { color: palette.textMuted }]}>
                vs {formatDurationCompact(effectiveBaselineMinutes)} baseline
              </Text>
            </View>
            <View style={[styles.metricDivider, { backgroundColor: palette.border }]} />
            <View style={styles.dualMetricRow}>
              <View style={[styles.metricBlock, { flex: 1 }]}>
                <View style={styles.streakRow}>
                  <Flame size={14} color={palette.accent} />
                  <Text style={[styles.metricLabel, { color: palette.textMuted }]}>Streak</Text>
                </View>
                <Text style={[styles.metricValueSm, { color: palette.text }]}>
                  {currentStreakDays}d
                </Text>
              </View>
              <View style={[styles.metricBlock, { flex: 1 }]}>
                <View style={styles.streakRow}>
                  <ShieldCheck size={14} color={palette.primary} />
                  <Text style={[styles.metricLabel, { color: palette.textMuted }]}>Resisted</Text>
                </View>
                <Text style={[styles.metricValueSm, { color: palette.text }]}>
                  {urgesResistedToday}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.heroActions}>
          <CozyButton
            label="Preview Cozy Shield"
            variant="secondary"
            compact
            icon={<Shield size={15} color={palette.text} />}
            onPress={() => void handleTestShield()}
            style={{ flex: 1 }}
          />
          <CozyButton
            label="Need an Idea?"
            variant="primary"
            compact
            icon={<Sparkles size={15} color={palette.primaryText} />}
            onPress={() => router.push('/(tabs)/coach')}
            style={{ flex: 1 }}
          />
        </View>
      </CozyCard>

      {/* 1-Tap Focus Session */}
      <FocusSessionCard />

      {/* Active Schedules Banner */}
      {activeSchedules.length > 0 ? (
        <CozyCard style={[styles.scheduleBanner, { backgroundColor: palette.primarySoft }]}>
          <Moon size={18} color={palette.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.scheduleTitle, { color: palette.primary }]}>
              {activeSchedules[0].name} is active
            </Text>
            <Text style={[styles.scheduleSub, { color: palette.textSecondary }]}>
              {formatMinutesToClock(activeSchedules[0].startMinute)} –{' '}
              {formatMinutesToClock(activeSchedules[0].endMinute)}
            </Text>
          </View>
          <CozyBadge label="Protected" tone="primary" />
        </CozyCard>
      ) : null}

      {/* Daily Budgets */}
      <SectionHeader
        title="Today’s Budgets"
        subtitle="Tap a category for stats & quick budget edits"
        action={
          <Pressable
            onPress={() => void refreshSystemState()}
            style={[styles.iconChip, { backgroundColor: palette.surfaceSubtle }]}
          >
            <RefreshCw size={15} color={palette.textSecondary} />
          </Pressable>
        }
      />

      {categorySummaries.length === 0 ? (
        <CozyCard style={{ alignItems: 'center', gap: 10 }}>
          <Text style={[styles.emptyText, { color: palette.textSecondary }]}>
            No categories configured yet.
          </Text>
          <CozyButton
            label="Set Up Limits"
            compact
            onPress={() => router.push('/(tabs)/limits')}
          />
        </CozyCard>
      ) : (
        <View style={{ gap: Spacing.md }}>
          {categorySummaries.map((summary) => (
            <Pressable
              key={summary.category.id}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedCategoryId(summary.category.id);
              }}
              style={({ pressed }) => ({ opacity: pressed ? 0.86 : 1 })}
            >
              <CozyCard style={{ gap: 10 }}>
                <View style={styles.catHeader}>
                  <View style={styles.catTitleRow}>
                    <View
                      style={[styles.catDot, { backgroundColor: summary.category.color }]}
                    />
                    <Text style={[styles.catName, { color: palette.text }]}>
                      {summary.category.name}
                    </Text>
                  </View>
                  <View style={styles.catUsageRight}>
                    <Text
                      style={[
                        styles.catUsageText,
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

                <View style={styles.catFooter}>
                  <Text style={[styles.catMeta, { color: palette.textMuted }]}>
                    {summary.apps.length === 0
                      ? 'Tap to view stats or edit budget'
                      : summary.apps
                          .slice(0, 3)
                          .map((a) => `${a.rule.appName} (${a.usedMinutes}m)`)
                          .join(' · ')}
                  </Text>
                  <CozyBadge
                    label={summary.effectiveDifficulty.toUpperCase()}
                    tone={
                      summary.effectiveDifficulty === 'hard'
                        ? 'danger'
                        : summary.effectiveDifficulty === 'medium'
                          ? 'warning'
                          : 'primary'
                    }
                  />
                </View>
              </CozyCard>
            </Pressable>
          ))}
        </View>
      )}

      {/* Peak Scrolling Window Insight (On-Device) */}
      {peakScrollWindow ? (
        <CozyCard style={{ gap: 10 }}>
          <View style={styles.insightHeader}>
            <View style={[styles.insightIcon, { backgroundColor: palette.accentSoft }]}>
              <Clock size={16} color={palette.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.insightEyebrow, { color: palette.accent }]}>
                PEAK SCROLLING WINDOW
              </Text>
              <Text style={[styles.insightTitle, { color: palette.text }]}>
                Most active around {peakScrollWindow.label}
              </Text>
            </View>
          </View>
          <Text style={[styles.insightBody, { color: palette.textSecondary }]}>
            {peakScrollWindow.suggestion}
          </Text>
          <CozyButton
            label="Adjust Time Schedules"
            variant="secondary"
            compact
            onPress={() => router.push('/(tabs)/limits')}
          />
        </CozyCard>
      ) : null}

      {/* Time Reclaimed Milestones */}
      <SectionHeader
        title="Time Reclaimed"
        subtitle={`${milestoneProgress.unlockedCount} milestone${
          milestoneProgress.unlockedCount === 1 ? '' : 's'
        } unlocked on-device`}
      />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.insightHeader}>
          <View style={[styles.insightIcon, { backgroundColor: palette.primarySoft }]}>
            <Award size={18} color={palette.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.insightTitle, { color: palette.text }]}>
              {milestoneProgress.latestUnlocked
                ? milestoneProgress.latestUnlocked.title
                : 'First Milestone Ahead'}
            </Text>
            <Text style={[styles.insightBody, { color: palette.textMuted }]}>
              {milestoneProgress.latestUnlocked
                ? milestoneProgress.latestUnlocked.subtitle
                : `Next up: ${milestoneProgress.nextMilestone.title}`}
            </Text>
          </View>
          <CozyBadge
            label={formatDurationCompact(milestoneProgress.totalReclaimedMinutes)}
            tone="primary"
          />
        </View>

        <CozyProgressBar progress={milestoneProgress.progressToNext} color={palette.primary} />

        <View style={styles.milestoneFooter}>
          <Text style={[styles.catMeta, { color: palette.textMuted }]}>
            Next: {milestoneProgress.nextMilestone.title} (
            {formatDurationCompact(milestoneProgress.nextMilestone.minutesRequired)})
          </Text>
          <Text style={[styles.milestonePct, { color: palette.primary }]}>
            {Math.round(milestoneProgress.progressToNext * 100)}%
          </Text>
        </View>
      </CozyCard>

      {/* Daily Motivation Quote Card */}
      <SectionHeader title="Quiet Reminder" subtitle="Tap for another gentle nudge" />
      <Pressable onPress={() => setQuoteIdx((i) => i + 1)}>
        <CozyCard style={{ gap: 10 }}>
          <View style={styles.quoteTop}>
            <ShieldCheck size={16} color={palette.accent} />
            <Text style={[styles.quoteTag, { color: palette.accent }]}>
              {preferences.quoteTone.toUpperCase()} TONE
            </Text>
          </View>
          <Text style={[styles.quoteBody, { color: palette.text }]}>“{activeQuote.text}”</Text>
          <View style={styles.quoteFooter}>
            <Text style={[styles.quoteAuthor, { color: palette.textMuted }]}>
              — {activeQuote.author}
            </Text>
            <Zap size={14} color={palette.textMuted} />
          </View>
        </CozyCard>
      </Pressable>

      <InterventionPreviewModal
        visible={previewVisible}
        difficulty={preferences.globalDifficulty}
        appName="Instagram"
        quoteText={activeQuote.text}
        quoteAuthor={activeQuote.author}
        swapIdea={activeSwap}
        onClose={() => setPreviewVisible(false)}
      />

      <CategoryDetailModal
        categoryId={selectedCategoryId}
        onClose={() => setSelectedCategoryId(null)}
        onManageApps={() => router.push('/(tabs)/limits')}
      />
    </CozyScreen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  greeting: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: Spacing.md,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusSub: {
    fontSize: 12,
    marginTop: 1,
  },
  heroCard: {
    gap: Spacing.lg,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  heroStats: {
    flex: 1,
    gap: Spacing.md,
  },
  metricBlock: {
    gap: 3,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  metricValueSm: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  metricSub: {
    fontSize: 11,
  },
  dualMetricRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricDivider: {
    height: 1,
    width: '100%',
  },
  heroActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  scheduleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: Spacing.md,
  },
  scheduleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  scheduleSub: {
    fontSize: 12,
    marginTop: 1,
  },
  iconChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catTitleRow: {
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
  catUsageRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  catUsageText: {
    fontSize: 14,
    fontWeight: '600',
  },
  catFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catMeta: {
    fontSize: 12,
    flex: 1,
  },
  quoteTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quoteTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  quoteBody: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500',
  },
  quoteFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quoteAuthor: {
    fontSize: 13,
    fontWeight: '600',
  },
  insightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  insightIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  insightTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 1,
  },
  insightBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  milestoneFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  milestonePct: {
    fontSize: 12,
    fontWeight: '700',
  },
});
