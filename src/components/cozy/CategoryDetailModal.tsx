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
import { Minus, Plus, Trash2, X } from 'lucide-react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { AppIconAvatar } from '@/components/cozy/AppIconAvatar';
import { CozyButton } from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { getTodayDateKey } from '@/db/database';
import { computeCategoryWeekMinutes } from '@/services/insights';
import {
  CategoryUsageSummary,
  formatDurationCompact,
  getHardModeLockRemainingMinutes,
} from '@/services/ruleEngine';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';

const QUICK_LIMITS = [15, 30, 45, 60, 90];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface DayBar {
  key: string;
  label: string;
  minutes: number;
  isToday: boolean;
}

export function CategoryDetailModal({
  categoryId,
  onClose,
  onAddApps,
}: {
  categoryId: string | null;
  onClose: () => void;
  onAddApps: (catId: string) => void;
}) {
  const { palette } = useCozyTheme();
  const {
    preferences,
    categorySummaries,
    appIconsByPackage,
    weeklyUsage,
    hardModeLocked,
    saveCategory,
    removeAppRule,
  } = useStillness();

  const summary: CategoryUsageSummary | undefined = useMemo(
    () => categorySummaries.find((s) => s.category.id === categoryId),
    [categorySummaries, categoryId]
  );

  const { weekBars, weeklyAverage } = useMemo(() => {
    if (!summary) return { weekBars: [] as DayBar[], weeklyAverage: 0 };
    const todayKey = getTodayDateKey();
    const catPackages = new Set(summary.apps.map((a) => a.rule.packageName));
    const nativeMap =
      weeklyUsage.daily.length > 0 && catPackages.size > 0
        ? computeCategoryWeekMinutes(weeklyUsage.daily, catPackages, todayKey, summary.usedMinutes)
        : null;

    const bars: DayBar[] = [];
    const now = new Date();
    let sum = 0;
    let count = 0;
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const isToday = offset === 0;
      const mins = nativeMap ? (nativeMap.get(key) ?? 0) : isToday ? summary.usedMinutes : 0;
      if (mins > 0 || isToday) {
        sum += mins;
        count += 1;
      }
      bars.push({ key, label: DAY_LETTERS[d.getDay()], minutes: mins, isToday });
    }
    return { weekBars: bars, weeklyAverage: count > 0 ? Math.round(sum / count) : 0 };
  }, [summary, weeklyUsage.daily]);

  if (!summary) return null;

  const { category, usedMinutes, limitMinutes, ratio, isExceeded, apps } = summary;
  const remaining = Math.max(0, limitMinutes - usedMinutes);
  const over = Math.max(0, usedMinutes - limitMinutes);
  const ringColor = isExceeded ? palette.danger : category.color;

  // Donut Ring geometry
  const ringSize = 168;
  const strokeWidth = 13;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - Math.max(0, Math.min(1, ratio)));

  // 7-day chart geometry
  const chartWidth = 280;
  const chartHeight = 96;
  const maxMins = Math.max(limitMinutes * 1.15, ...weekBars.map((b) => b.minutes), 30);
  const limitY = chartHeight - (limitMinutes / maxMins) * (chartHeight - 14) - 6;

  const lockRemaining = getHardModeLockRemainingMinutes(preferences);
  const guardLock = () => {
    if (hardModeLocked) {
      Alert.alert('Locked', `Hard Mode edit lock has ${lockRemaining}m remaining.`);
      return true;
    }
    return false;
  };

  const setLimit = async (next: number) => {
    const safe = Math.max(5, Math.min(300, next));
    if (safe > category.dailyLimitMinutes && guardLock()) return;
    void Haptics.selectionAsync();
    await saveCategory({ ...category, dailyLimitMinutes: safe });
  };

  return (
    <Modal
      visible={categoryId !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <View style={styles.topBar}>
          <View style={styles.titleRow}>
            <View style={[styles.dot, { backgroundColor: category.color }]} />
            <Text style={[styles.sheetTitle, { color: palette.text }]}>{category.name}</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSubtle }]}
          >
            <X size={18} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {/* Donut + 7-Day Chart in One Clean Visual Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surfaceElevated, borderColor: palette.border, gap: 18 },
            ]}
          >
            <View style={styles.donutWrap}>
              <Svg width={ringSize} height={ringSize}>
                <Circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  stroke={palette.surfaceSubtle}
                  strokeWidth={strokeWidth}
                  fill="none"
                />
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
                <Text style={[styles.bigNum, { color: isExceeded ? palette.danger : palette.text }]}>
                  {isExceeded ? `+${formatDurationCompact(over)}` : formatDurationCompact(remaining)}
                </Text>
                <Text style={[styles.caption, { color: palette.textMuted }]}>
                  {isExceeded ? 'over limit' : 'left today'}
                </Text>
                <Text style={[styles.subCaption, { color: palette.textSecondary }]}>
                  {formatDurationCompact(usedMinutes)} / {formatDurationCompact(limitMinutes)}
                </Text>
              </View>
            </View>

            {/* Compact 7-Day Bars */}
            <View style={{ alignItems: 'center', gap: 4 }}>
              <View style={[styles.rowSpread, { width: chartWidth }]}>
                <Text style={[styles.miniTitle, { color: palette.textMuted }]}>Last 7 days</Text>
                <Text style={[styles.miniTitle, { color: palette.textMuted }]}>
                  Avg {formatDurationCompact(weeklyAverage)}/day
                </Text>
              </View>
              <Svg width={chartWidth} height={chartHeight}>
                <Line
                  x1={0}
                  y1={limitY}
                  x2={chartWidth}
                  y2={limitY}
                  stroke={palette.accent}
                  strokeWidth={1.2}
                  strokeDasharray="4 4"
                  opacity={0.7}
                />
                {weekBars.map((bar, idx) => {
                  const slotW = chartWidth / 7;
                  const barW = 20;
                  const x = idx * slotW + (slotW - barW) / 2;
                  const h = Math.max(
                    bar.minutes > 0 ? 8 : 4,
                    (bar.minutes / maxMins) * (chartHeight - 14)
                  );
                  const y = chartHeight - h - 3;
                  const fill = bar.isToday
                    ? bar.minutes > limitMinutes
                      ? palette.danger
                      : category.color
                    : bar.minutes > 0
                      ? palette.border
                      : palette.surfaceSubtle;
                  return (
                    <Rect key={bar.key} x={x} y={y} width={barW} height={h} rx={7} fill={fill} />
                  );
                })}
              </Svg>
              <View style={[styles.daysRow, { width: chartWidth }]}>
                {weekBars.map((b) => (
                  <Text
                    key={b.key}
                    style={[
                      styles.dayLabel,
                      {
                        color: b.isToday ? palette.text : palette.textMuted,
                        fontWeight: b.isToday ? '700' : '500',
                      },
                    ]}
                  >
                    {b.isToday ? 'Now' : b.label}
                  </Text>
                ))}
              </View>
            </View>
          </View>

          {/* Daily Limit Editor */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border, gap: 14 },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Daily Limit</Text>
              <Switch
                value={category.enabled}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.surfaceElevated}
                onValueChange={(v) => {
                  if (!v && guardLock()) return;
                  void saveCategory({ ...category, enabled: v });
                }}
              />
            </View>

            <View
              style={[
                styles.stepper,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}
            >
              <Pressable
                onPress={() => void setLimit(category.dailyLimitMinutes - 5)}
                style={[styles.circleBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Minus size={18} color={palette.text} />
              </Pressable>
              <Text style={[styles.stepperVal, { color: palette.text }]}>
                {formatDurationCompact(category.dailyLimitMinutes)} / day
              </Text>
              <Pressable
                onPress={() => void setLimit(category.dailyLimitMinutes + 5)}
                style={[styles.circleBtn, { backgroundColor: palette.surfaceElevated }]}
              >
                <Plus size={18} color={palette.text} />
              </Pressable>
            </View>

            <View style={styles.presetRow}>
              {QUICK_LIMITS.map((m) => {
                const active = category.dailyLimitMinutes === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => void setLimit(m)}
                    style={[
                      styles.presetChip,
                      { backgroundColor: active ? category.color : palette.surfaceSubtle },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: active ? '#FCF9F4' : palette.textSecondary,
                      }}
                    >
                      {formatDurationCompact(m)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.appName, { color: palette.text }]}>5s Mindful Pause</Text>
                <Text style={[styles.caption, { color: palette.textMuted }]}>
                  Brief breath before opening these apps
                </Text>
              </View>
              <Switch
                value={category.mindfulLaunchPause}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.surfaceElevated}
                onValueChange={(v) => {
                  if (!v && guardLock()) return;
                  void saveCategory({ ...category, mindfulLaunchPause: v });
                }}
              />
            </View>
          </View>

          {/* Apps in This Category */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border, gap: 12 },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Blocked Apps</Text>
              <CozyButton
                label="Add"
                compact
                icon={<Plus size={14} color={palette.primaryText} />}
                onPress={() => {
                  onClose();
                  onAddApps(category.id);
                }}
              />
            </View>

            {apps.length === 0 ? (
              <Text style={[styles.caption, { color: palette.textMuted }]}>
                No apps here yet. Tap Add to pick apps to limit.
              </Text>
            ) : (
              apps.map(({ rule, usedMinutes: appMins }) => (
                <View key={rule.id} style={styles.appItem}>
                  <AppIconAvatar
                    appName={rule.appName}
                    iconUri={appIconsByPackage[rule.packageName]}
                    size={34}
                    accentColor={category.color}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.appName, { color: palette.text }]}>{rule.appName}</Text>
                    <Text style={[styles.caption, { color: palette.textMuted }]}>
                      {formatDurationCompact(appMins)} used today
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      if (guardLock()) return;
                      void removeAppRule(rule.id);
                    }}
                  >
                    <Trash2 size={16} color={palette.textMuted} />
                  </Pressable>
                </View>
              ))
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  sheetTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 40,
    gap: Spacing.md,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  donutWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    gap: 2,
  },
  bigNum: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  caption: {
    fontSize: 12,
  },
  subCaption: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  rowSpread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  miniTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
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
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 10,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperVal: {
    fontSize: 18,
    fontWeight: '700',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  divider: {
    height: 1,
    width: '100%',
  },
  appItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  appName: {
    fontSize: 15,
    fontWeight: '600',
  },
});
