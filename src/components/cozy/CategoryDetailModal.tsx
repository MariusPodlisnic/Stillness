import React, { useMemo } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Clock,
  Lock,
  Minus,
  Plus,
  Shield,
  SlidersHorizontal,
  Sun,
  TrendingDown,
  X,
} from 'lucide-react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { AppIconAvatar } from '@/components/cozy/AppIconAvatar';
import { useStillness } from '@/context/StillnessContext';
import { getTodayDateKey } from '@/db/database';
import { computeCategoryWeekMinutes, computePeakWindow } from '@/services/insights';
import {
  CategoryUsageSummary,
  formatDurationCompact,
  getHardModeLockRemainingMinutes,
} from '@/services/ruleEngine';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { DifficultyLevel } from '@/types/stillness';

const QUICK_BUDGET_PRESETS = [15, 30, 45, 60, 90];
const SESSION_CAP_OPTIONS: (number | null)[] = [null, 5, 10, 15, 20, 30];
const COOLDOWN_OPTIONS = [10, 15, 30];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface RhythmBar {
  key: string;
  label: string;
  minutes: number;
  isToday: boolean;
}

export function CategoryDetailModal({
  categoryId,
  onClose,
  onManageApps,
}: {
  categoryId: string | null;
  onClose: () => void;
  onManageApps: () => void;
}) {
  const { palette } = useCozyTheme();
  const {
    isPro,
    preferences,
    categorySummaries,
    appIconsByPackage,
    weeklyUsage,
    dailyStats,
    totalTrackedMinutesToday,
    hardModeLocked,
    saveCategory,
    saveAppRule,
    openPaywall,
  } = useStillness();

  const summary: CategoryUsageSummary | undefined = useMemo(
    () => categorySummaries.find((s) => s.category.id === categoryId),
    [categorySummaries, categoryId]
  );

  // Build real 7-day per-category rhythm series directly from Android's UsageStatsManager
  const { weekBars, weeklyAverageMinutes, categoryPeak } = useMemo(() => {
    if (!summary) {
      return { weekBars: [] as RhythmBar[], weeklyAverageMinutes: 0, categoryPeak: null };
    }
    const todayKey = getTodayDateKey();
    const catPackages = new Set(summary.apps.map((a) => a.rule.packageName));
    const hasNativeWeekly = weeklyUsage.daily.length > 0 && catPackages.size > 0;

    const nativeDayMap = hasNativeWeekly
      ? computeCategoryWeekMinutes(weeklyUsage.daily, catPackages, todayKey, summary.usedMinutes)
      : null;

    const statByDate = new Map(dailyStats.map((d) => [d.dateKey, d]));
    const categoryShare =
      totalTrackedMinutesToday > 0
        ? summary.usedMinutes / totalTrackedMinutesToday
        : 1 / Math.max(1, categorySummaries.length);

    const bars: RhythmBar[] = [];
    const now = new Date();
    let totalWeekMins = 0;
    let activeDayCount = 0;

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const isToday = offset === 0;

      let mins = 0;
      if (nativeDayMap) {
        mins = nativeDayMap.get(key) ?? 0;
      } else if (isToday) {
        mins = summary.usedMinutes;
      } else {
        const stored = statByDate.get(key);
        mins = stored ? Math.round(stored.trackedMinutes * categoryShare) : 0;
      }

      if (mins > 0 || isToday) {
        totalWeekMins += mins;
        activeDayCount += 1;
      }

      bars.push({
        key,
        label: DAY_LETTERS[d.getDay()],
        minutes: mins,
        isToday,
      });
    }

    const avg = activeDayCount > 0 ? Math.round(totalWeekMins / activeDayCount) : 0;
    const peak = computePeakWindow(weeklyUsage.hourly, catPackages);
    return { weekBars: bars, weeklyAverageMinutes: avg, categoryPeak: peak };
  }, [
    summary,
    weeklyUsage.daily,
    weeklyUsage.hourly,
    dailyStats,
    totalTrackedMinutesToday,
    categorySummaries.length,
  ]);

  if (!summary) return null;

  const { category, usedMinutes, limitMinutes, ratio, isExceeded, effectiveDifficulty, apps } =
    summary;

  const remainingMinutes = Math.max(0, limitMinutes - usedMinutes);
  const overMinutes = Math.max(0, usedMinutes - limitMinutes);
  const percentUsed = Math.round(ratio * 100);
  const shareOfDay =
    totalTrackedMinutesToday > 0
      ? Math.round((usedMinutes / totalTrackedMinutesToday) * 100)
      : 0;

  const ringColor = isExceeded ? palette.danger : category.color;

  // SVG Donut geometry
  const ringSize = 184;
  const strokeWidth = 14;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(1, ratio));
  const strokeDashoffset = circumference * (1 - clampedProgress);

  // SVG 7-day chart geometry
  const chartWidth = 290;
  const chartHeight = 112;
  const maxMinutes = Math.max(limitMinutes * 1.2, ...weekBars.map((b) => b.minutes), 30);
  const limitY = chartHeight - (limitMinutes / maxMinutes) * (chartHeight - 16) - 8;

  const lockRemaining = getHardModeLockRemainingMinutes(preferences);

  const guardEditLock = (): boolean => {
    if (hardModeLocked) {
      Alert.alert(
        'Commitment Lock Active',
        `Hard Mode edit cooldown has ${lockRemaining} min remaining. You set this boundary to protect your focus.`
      );
      return true;
    }
    return false;
  };

  const handleSetBudget = async (nextMinutes: number) => {
    const safe = Math.max(5, Math.min(360, nextMinutes));
    if (safe > category.dailyLimitMinutes && guardEditLock()) return;
    void Haptics.selectionAsync();
    await saveCategory({ ...category, dailyLimitMinutes: safe });
  };

  const handleSetPace = async (nextPace: DifficultyLevel | null) => {
    if (nextPace === 'hard' && !isPro) {
      openPaywall('Per-category Hard Mode is included in Stillness Pro.');
      return;
    }
    if (guardEditLock()) return;
    void Haptics.selectionAsync();
    await saveCategory({ ...category, difficultyOverride: nextPace });
  };

  const handleToggleEnabled = async (enabled: boolean) => {
    if (!enabled && guardEditLock()) return;
    await saveCategory({ ...category, enabled });
  };

  const handleSetSessionCap = async (minutes: number | null) => {
    if (minutes === null && category.sessionCapMinutes !== null && guardEditLock()) return;
    if (
      minutes !== null &&
      category.sessionCapMinutes !== null &&
      minutes > category.sessionCapMinutes &&
      guardEditLock()
    ) {
      return;
    }
    void Haptics.selectionAsync();
    await saveCategory({ ...category, sessionCapMinutes: minutes });
  };

  const handleSetSessionCooldown = async (minutes: number) => {
    if (minutes < category.sessionCooldownMinutes && guardEditLock()) return;
    void Haptics.selectionAsync();
    await saveCategory({ ...category, sessionCooldownMinutes: minutes });
  };

  const handleToggleLaunchPause = async (enabled: boolean) => {
    if (!enabled && guardEditLock()) return;
    void Haptics.selectionAsync();
    await saveCategory({ ...category, mindfulLaunchPause: enabled });
  };

  return (
    <Modal
      visible={categoryId !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.titleCluster}>
            <View style={[styles.dotLg, { backgroundColor: category.color }]} />
            <View>
              <Text style={[styles.sheetTitle, { color: palette.text }]}>{category.name}</Text>
              <Text style={[styles.sheetSub, { color: palette.textMuted }]}>
                Today’s rhythm & budget controls
              </Text>
            </View>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSubtle }]}
          >
            <X size={18} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollBody}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Circular Budget Ring */}
          <View
            style={[
              styles.card,
              styles.heroCard,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
            ]}
          >
            <View style={styles.donutWrap}>
              <Svg width={ringSize} height={ringSize}>
                {/* Soft Background Track */}
                <Circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  stroke={palette.surfaceSubtle}
                  strokeWidth={strokeWidth}
                  fill="none"
                />
                {/* Active Fill Arc */}
                <Circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  stroke={ringColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={strokeDashoffset}
                  fill="none"
                  rotation="-90"
                  origin={`${ringSize / 2}, ${ringSize / 2}`}
                />
              </Svg>
              <View style={styles.donutCenter}>
                <Text
                  style={[
                    styles.donutBig,
                    { color: isExceeded ? palette.danger : palette.text },
                  ]}
                >
                  {isExceeded
                    ? `+${formatDurationCompact(overMinutes)}`
                    : formatDurationCompact(remainingMinutes)}
                </Text>
                <Text style={[styles.donutCaption, { color: palette.textMuted }]}>
                  {isExceeded ? 'over daily budget' : 'left today'}
                </Text>
                <View
                  style={[
                    styles.percentPill,
                    {
                      backgroundColor: isExceeded ? palette.dangerSoft : palette.primarySoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.percentText,
                      { color: isExceeded ? palette.danger : palette.primary },
                    ]}
                  >
                    {percentUsed}% of {formatDurationCompact(limitMinutes)}
                  </Text>
                </View>
              </View>
            </View>

            {/* 3 Cozy KPI Tiles */}
            <View style={styles.kpiRow}>
              <View style={[styles.kpiTile, { backgroundColor: palette.surfaceSubtle }]}>
                <Clock size={14} color={category.color} />
                <Text style={[styles.kpiValue, { color: palette.text }]}>
                  {formatDurationCompact(usedMinutes)}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Used today</Text>
              </View>

              <View style={[styles.kpiTile, { backgroundColor: palette.surfaceSubtle }]}>
                <TrendingDown size={14} color={palette.primary} />
                <Text style={[styles.kpiValue, { color: palette.text }]}>{shareOfDay}%</Text>
                <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Of tracked</Text>
              </View>

              <View style={[styles.kpiTile, { backgroundColor: palette.surfaceSubtle }]}>
                <Shield size={14} color={palette.accent} />
                <Text style={[styles.kpiValue, { color: palette.text }]}>
                  {effectiveDifficulty.charAt(0).toUpperCase() + effectiveDifficulty.slice(1)}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>Active pace</Text>
              </View>
            </View>
          </View>

          {/* 7-Day Calm Rhythm Chart */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border, gap: 12 },
            ]}
          >
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>7-Day Rhythm</Text>
                <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
                  Avg {formatDurationCompact(weeklyAverageMinutes)}/day · dashed line ={' '}
                  {formatDurationCompact(limitMinutes)} limit
                </Text>
              </View>
            </View>

            <View style={styles.chartWrap}>
              <View style={[styles.chartValuesRow, { width: chartWidth }]}>
                {weekBars.map((bar) => (
                  <View key={`val-${bar.key}`} style={styles.chartLabelCol}>
                    <Text
                      style={[
                        styles.chartValText,
                        { color: bar.isToday ? category.color : palette.textMuted },
                      ]}
                    >
                      {bar.minutes > 0 ? `${bar.minutes}m` : '–'}
                    </Text>
                  </View>
                ))}
              </View>

              <Svg width={chartWidth} height={chartHeight}>
                {/* Budget Threshold Line */}
                <Line
                  x1={0}
                  y1={limitY}
                  x2={chartWidth}
                  y2={limitY}
                  stroke={palette.accent}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  opacity={0.75}
                />

                {/* 7 Rounded Vertical Pill Bars */}
                {weekBars.map((bar, idx) => {
                  const slotW = chartWidth / 7;
                  const barW = 22;
                  const x = idx * slotW + (slotW - barW) / 2;
                  const rawH = (bar.minutes / maxMinutes) * (chartHeight - 16);
                  const barH = Math.max(bar.minutes > 0 ? 10 : 5, rawH);
                  const y = chartHeight - barH - 4;
                  const over = bar.minutes > limitMinutes;
                  const fill = bar.isToday
                    ? over
                      ? palette.danger
                      : category.color
                    : bar.minutes > 0
                      ? palette.border
                      : palette.surfaceSubtle;

                  return (
                    <Rect
                      key={bar.key}
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={8}
                      ry={8}
                      fill={fill}
                    />
                  );
                })}
              </Svg>

              <View style={[styles.chartLabelsRow, { width: chartWidth }]}>
                {weekBars.map((bar) => (
                  <View key={bar.key} style={styles.chartLabelCol}>
                    <Text
                      style={[
                        styles.chartDayText,
                        {
                          color: bar.isToday ? palette.text : palette.textMuted,
                          fontWeight: bar.isToday ? '700' : '500',
                        },
                      ]}
                    >
                      {bar.isToday ? 'Today' : bar.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {categoryPeak ? (
              <View style={[styles.peakPill, { backgroundColor: palette.accentSoft }]}>
                <Sun size={15} color={palette.accent} />
                <Text style={[styles.peakText, { color: palette.accent }]}>
                  Peak window for {category.name}: {categoryPeak.label}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Edit Usage Budget & Pace */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border, gap: 16 },
            ]}
          >
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Adjust Daily Limit
                </Text>
                <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
                  Changes sync instantly to the background guard
                </Text>
              </View>
              <Switch
                value={category.enabled}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.surfaceElevated}
                onValueChange={(v) => void handleToggleEnabled(v)}
              />
            </View>

            {/* Big Cozy Stepper */}
            <View
              style={[
                styles.stepperBar,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}
            >
              <Pressable
                onPress={() => void handleSetBudget(category.dailyLimitMinutes - 5)}
                style={[styles.circleBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Minus size={18} color={palette.text} />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.stepperBig, { color: palette.text }]}>
                  {formatDurationCompact(category.dailyLimitMinutes)}
                </Text>
                <Text style={[styles.stepperSub, { color: palette.textMuted }]}>per day</Text>
              </View>
              <Pressable
                onPress={() => void handleSetBudget(category.dailyLimitMinutes + 5)}
                style={[styles.circleBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Plus size={18} color={palette.text} />
              </Pressable>
            </View>

            {/* Quick Preset Chips */}
            <View style={styles.presetsRow}>
              {QUICK_BUDGET_PRESETS.map((mins) => {
                const selected = category.dailyLimitMinutes === mins;
                return (
                  <Pressable
                    key={mins}
                    onPress={() => void handleSetBudget(mins)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: selected ? category.color : palette.surfaceSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        { color: selected ? '#FCF9F4' : palette.textSecondary },
                      ]}
                    >
                      {formatDurationCompact(mins)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Per-Category Difficulty Pace */}
            <View style={{ gap: 8 }}>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                Category Pace Override
              </Text>
              <View style={styles.paceRow}>
                {(
                  [
                    { id: null, label: 'Auto' },
                    { id: 'easy', label: 'Easy' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'hard', label: 'Hard' },
                  ] as { id: DifficultyLevel | null; label: string }[]
                ).map((opt) => {
                  const selected = category.difficultyOverride === opt.id;
                  const lockedPro = opt.id === 'hard' && !isPro;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => void handleSetPace(opt.id)}
                      style={[
                        styles.paceBtn,
                        {
                          backgroundColor: selected ? palette.primary : palette.surfaceSubtle,
                        },
                      ]}
                    >
                      <View style={styles.paceInner}>
                        {lockedPro ? (
                          <Lock
                            size={11}
                            color={selected ? palette.primaryText : palette.textMuted}
                          />
                        ) : null}
                        <Text
                          style={[
                            styles.paceText,
                            { color: selected ? palette.primaryText : palette.text },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Anti-Binge Session Cap & Mindful Launch Pause */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border, gap: 14 },
            ]}
          >
            <View>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Anti-Doomscroll Friction
              </Text>
              <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
                Break mindless loops before your whole budget disappears
              </Text>
            </View>

            {/* Session Cap */}
            <View style={{ gap: 8 }}>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                Max Continuous Sitting (Session Cap)
              </Text>
              <View style={styles.presetsRow}>
                {SESSION_CAP_OPTIONS.map((mins) => {
                  const selected = category.sessionCapMinutes === mins;
                  return (
                    <Pressable
                      key={mins === null ? 'off' : String(mins)}
                      onPress={() => void handleSetSessionCap(mins)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: selected ? palette.primary : palette.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          { color: selected ? palette.primaryText : palette.textSecondary },
                        ]}
                      >
                        {mins === null ? 'Off' : `${mins}m`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Cooldown Breather when Session Cap is enabled */}
            {category.sessionCapMinutes !== null ? (
              <View style={styles.rowBetween}>
                <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                  Breather cooldown
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {COOLDOWN_OPTIONS.map((mins) => {
                    const selected = category.sessionCooldownMinutes === mins;
                    return (
                      <Pressable
                        key={mins}
                        onPress={() => void handleSetSessionCooldown(mins)}
                        style={[
                          styles.cooldownChip,
                          {
                            backgroundColor: selected ? palette.accent : palette.surfaceSubtle,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetText,
                            { color: selected ? '#FCF9F4' : palette.textSecondary },
                          ]}
                        >
                          {mins}m
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Mindful Launch Pause Switch */}
            <View style={[styles.dividerLine, { backgroundColor: palette.border }]} />
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.appName, { color: palette.text }]}>
                  Mindful 5s Launch Pause
                </Text>
                <Text style={[styles.appMeta, { color: palette.textMuted }]}>
                  Ask “is this intentional?” for 5 seconds when opening apps here
                </Text>
              </View>
              <Switch
                value={category.mindfulLaunchPause}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.surfaceElevated}
                onValueChange={(v) => void handleToggleLaunchPause(v)}
              />
            </View>
          </View>

          {/* App Breakdown Inside Category */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border, gap: 14 },
            ]}
          >
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>Apps in Category</Text>
                <Text style={[styles.sectionSub, { color: palette.textMuted }]}>
                  {apps.length === 0
                    ? 'Assign apps to start tracking'
                    : 'Tap +/- to set an individual app cap'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  onClose();
                  onManageApps();
                }}
                style={[styles.manageChip, { backgroundColor: palette.primarySoft }]}
              >
                <SlidersHorizontal size={13} color={palette.primary} />
                <Text style={[styles.manageText, { color: palette.primary }]}>Manage</Text>
              </Pressable>
            </View>

            {apps.length === 0 ? (
              <Text style={[styles.emptyCopy, { color: palette.textMuted }]}>
                No apps assigned to {category.name} yet. Tap “Manage” to pick apps from your phone.
              </Text>
            ) : (
              <View style={{ gap: 14 }}>
                {apps.map(({ rule, usedMinutes: appMins, isExceeded: appOver }) => {
                  const share =
                    usedMinutes > 0
                      ? Math.max(0.06, Math.min(1, appMins / usedMinutes))
                      : 0.05;
                  return (
                    <View key={rule.id} style={{ gap: 8 }}>
                      <View style={styles.rowBetween}>
                        <View style={styles.appIdentity}>
                          <AppIconAvatar
                            appName={rule.appName}
                            iconUri={appIconsByPackage[rule.packageName]}
                            size={34}
                            accentColor={category.color}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.appName, { color: palette.text }]}>
                              {rule.appName}
                            </Text>
                            <Text style={[styles.appMeta, { color: palette.textMuted }]}>
                              {formatDurationCompact(appMins)} today
                              {rule.dailyLimitMinutes
                                ? ` · Cap: ${formatDurationCompact(rule.dailyLimitMinutes)}`
                                : ' · Shared pool'}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.miniStepper}>
                          <Pressable
                            onPress={() => {
                              const next =
                                rule.dailyLimitMinutes === null
                                  ? null
                                  : rule.dailyLimitMinutes <= 10
                                    ? null
                                    : rule.dailyLimitMinutes - 5;
                              void Haptics.selectionAsync();
                              void saveAppRule({ ...rule, dailyLimitMinutes: next });
                            }}
                            style={[styles.miniBtn, { backgroundColor: palette.surfaceSubtle }]}
                          >
                            <Minus size={13} color={palette.text} />
                          </Pressable>
                          <Text style={[styles.miniCap, { color: palette.text }]}>
                            {rule.dailyLimitMinutes ? `${rule.dailyLimitMinutes}m` : 'Pool'}
                          </Text>
                          <Pressable
                            onPress={() => {
                              if (guardEditLock()) return;
                              const next =
                                rule.dailyLimitMinutes === null ? 15 : rule.dailyLimitMinutes + 5;
                              void Haptics.selectionAsync();
                              void saveAppRule({ ...rule, dailyLimitMinutes: next });
                            }}
                            style={[styles.miniBtn, { backgroundColor: palette.surfaceSubtle }]}
                          >
                            <Plus size={13} color={palette.text} />
                          </Pressable>
                        </View>
                      </View>

                      <View
                        style={[styles.appTrack, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <View
                          style={[
                            styles.appFill,
                            {
                              width: `${Math.round(share * 100)}%`,
                              backgroundColor: appOver ? palette.danger : category.color,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingTop: 18,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  dotLg: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  sheetTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  sheetSub: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 48,
    gap: Spacing.md,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  heroCard: {
    alignItems: 'center',
    gap: Spacing.lg,
  },
  donutWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  donutBig: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  donutCaption: {
    fontSize: 12,
    fontWeight: '500',
  },
  percentPill: {
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  percentText: {
    fontSize: 11,
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    width: '100%',
  },
  kpiTile: {
    flex: 1,
    borderRadius: Radii.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionSub: {
    fontSize: 12,
    marginTop: 2,
  },
  chartWrap: {
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
  },
  chartValuesRow: {
    flexDirection: 'row',
  },
  chartValText: {
    fontSize: 10,
    fontWeight: '600',
  },
  chartLabelsRow: {
    flexDirection: 'row',
  },
  chartLabelCol: {
    flex: 1,
    alignItems: 'center',
  },
  chartDayText: {
    fontSize: 11,
  },
  peakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.md,
  },
  peakText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radii.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBig: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  stepperSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cooldownChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  dividerLine: {
    height: 1,
    width: '100%',
  },
  labelSmall: {
    fontSize: 12,
    fontWeight: '600',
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
    fontSize: 13,
    fontWeight: '700',
  },
  manageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  manageText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCopy: {
    fontSize: 13,
    lineHeight: 19,
  },
  appIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  appName: {
    fontSize: 14,
    fontWeight: '700',
  },
  appMeta: {
    fontSize: 12,
    marginTop: 1,
  },
  miniStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCap: {
    fontSize: 12,
    fontWeight: '700',
    minWidth: 36,
    textAlign: 'center',
  },
  appTrack: {
    height: 6,
    width: '100%',
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  appFill: {
    height: 6,
    borderRadius: Radii.pill,
  },
});
