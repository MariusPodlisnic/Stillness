import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Clock, Lock, Minus, Plus, Search, Trash2, X } from 'lucide-react-native';

import { AppIconAvatar } from '@/components/cozy/AppIconAvatar';
import {
  CozyBadge,
  CozyButton,
  CozyCard,
  CozyScreen,
  SectionHeader,
} from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import {
  canAddCategory,
  canAddSchedule,
  canAddTrackedApp,
} from '@/services/entitlements';
import {
  formatDurationCompact,
  formatMinutesToClock,
  getHardModeLockRemainingMinutes,
} from '@/services/ruleEngine';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { CategoryRule, DifficultyLevel, FREE_TIER_LIMITS } from '@/types/stillness';

const CATEGORY_COLORS = ['#C67658', '#567461', '#C88D48', '#7A6F9B', '#4F7A8C'];

export default function LimitsScreen() {
  const { palette } = useCozyTheme();
  const {
    isPro,
    preferences,
    categories,
    apps,
    schedules,
    installedApps,
    appIconsByPackage,
    hardModeLocked,
    setGlobalDifficulty,
    activateHardModeLock,
    saveCategory,
    removeCategory,
    saveAppRule,
    removeAppRule,
    saveSchedule,
    removeSchedule,
    openPaywall,
  } = useStillness();

  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatLimit, setNewCatLimit] = useState(30);

  const [showAppPicker, setShowAppPicker] = useState(false);
  const [appSearch, setAppSearch] = useState('');
  const [targetCategoryId, setTargetCategoryId] = useState<string>(categories[0]?.id ?? 'cat-social');

  const [showAddSchedule, setShowAddSchedule] = useState(false);
  const [schedName, setSchedName] = useState('');
  const [schedStartHour, setSchedStartHour] = useState(22);
  const [schedEndHour, setSchedEndHour] = useState(7);

  const lockRemaining = getHardModeLockRemainingMinutes(preferences);

  const filteredInstalled = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    const trackedSet = new Set(apps.map((a) => a.packageName));
    return installedApps.filter((a) => {
      if (trackedSet.has(a.packageName)) return false;
      if (!q) return true;
      return a.appName.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
    });
  }, [installedApps, apps, appSearch]);

  const guardEditLock = (): boolean => {
    if (hardModeLocked) {
      Alert.alert(
        'Commitment Lock Active',
        `Hard Mode edit cooldown has ${lockRemaining} min remaining. Stay strong—you set this boundary for yourself!`
      );
      return true;
    }
    return false;
  };

  const handleGlobalDifficulty = async (level: DifficultyLevel) => {
    if (level !== 'hard' && guardEditLock()) return;
    await setGlobalDifficulty(level);
  };

  const handleAdjustCategoryLimit = async (cat: CategoryRule, delta: number) => {
    if (delta > 0 && guardEditLock()) return;
    const nextLimit = Math.max(5, Math.min(360, cat.dailyLimitMinutes + delta));
    await saveCategory({ ...cat, dailyLimitMinutes: nextLimit });
  };

  const handleCycleCategoryDifficulty = async (cat: CategoryRule) => {
    if (guardEditLock()) return;
    const order: (DifficultyLevel | null)[] = [null, 'easy', 'medium', 'hard'];
    const currentIdx = order.indexOf(cat.difficultyOverride);
    let next = order[(currentIdx + 1) % order.length];
    if (next === 'hard' && !isPro) {
      openPaywall('Per-category Hard Mode is part of Stillness Pro.');
      next = null;
    }
    await saveCategory({ ...cat, difficultyOverride: next });
  };

  const handleCreateCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    await saveCategory({
      id: `cat-${Date.now()}`,
      name: trimmed,
      icon: 'sparkles',
      color: CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length],
      dailyLimitMinutes: newCatLimit,
      difficultyOverride: null,
      sessionCapMinutes: 15,
      sessionCooldownMinutes: 15,
      mindfulLaunchPause: false,
      enabled: true,
      sortOrder: categories.length,
    });
    setNewCatName('');
    setNewCatLimit(30);
    setShowAddCategory(false);
  };

  const handleCreateSchedule = async () => {
    const trimmed = schedName.trim() || 'Focus Window';
    await saveSchedule({
      id: `sched-${Date.now()}`,
      name: trimmed,
      startMinute: schedStartHour * 60,
      endMinute: schedEndHour * 60,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      categoryIds: [],
      difficulty: preferences.globalDifficulty,
      enabled: true,
    });
    setSchedName('');
    setShowAddSchedule(false);
  };

  return (
    <CozyScreen>
      <Text style={[styles.screenTitle, { color: palette.text }]}>Limits & Rhythm</Text>

      {/* Global Difficulty Preset */}
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>Default Pace</Text>
          {hardModeLocked ? (
            <CozyBadge label={`Locked · ${lockRemaining}m left`} tone="danger" />
          ) : null}
        </View>

        <View style={styles.segmented}>
          {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((level) => {
            const active = preferences.globalDifficulty === level;
            const lockedPro = level === 'hard' && !isPro;
            return (
              <Pressable
                key={level}
                onPress={() => void handleGlobalDifficulty(level)}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor: active ? palette.primary : palette.surfaceSubtle,
                  },
                ]}
              >
                <View style={styles.segInner}>
                  {lockedPro ? <Lock size={12} color={active ? palette.primaryText : palette.textMuted} /> : null}
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? palette.primaryText : palette.text },
                    ]}
                  >
                    {level.charAt(0).toUpperCase() + level.slice(1)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.helperText, { color: palette.textMuted }]}>
          {preferences.globalDifficulty === 'easy'
            ? 'Easy: Gentle notification + quote when time is up.'
            : preferences.globalDifficulty === 'medium'
              ? 'Medium: Cozy full-screen overlay + 10s calm breath before snooze.'
              : 'Hard: Strict full-screen shield back to home screen.'}
        </Text>

        {preferences.globalDifficulty === 'hard' && isPro && !hardModeLocked ? (
          <CozyButton
            label={`Lock Rules for ${preferences.hardModeCooldownMinutes} min`}
            variant="danger"
            compact
            icon={<Lock size={14} color={palette.danger} />}
            onPress={() => void activateHardModeLock(preferences.hardModeCooldownMinutes)}
          />
        ) : null}
      </CozyCard>

      {/* Categories Section */}
      <SectionHeader
        title="Categories"
        subtitle={
          isPro
            ? `${categories.length} categories · shared daily budgets`
            : `${categories.length}/${FREE_TIER_LIMITS.maxCategories} free categories`
        }
        action={
          <CozyButton
            label="Add"
            compact
            icon={<Plus size={14} color={palette.primaryText} />}
            onPress={() => {
              if (!canAddCategory(categories.length, isPro)) {
                openPaywall('Create unlimited categories with Stillness Pro.');
                return;
              }
              setShowAddCategory(true);
            }}
          />
        }
      />

      <View style={{ gap: Spacing.md }}>
        {categories.map((cat) => (
          <CozyCard key={cat.id} style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <View style={styles.catTitleWrap}>
                <View style={[styles.colorDot, { backgroundColor: cat.color }]} />
                <Text style={[styles.itemName, { color: palette.text }]}>{cat.name}</Text>
              </View>
              <Switch
                value={cat.enabled}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.surfaceElevated}
                onValueChange={(v) => {
                  if (!v && guardEditLock()) return;
                  void saveCategory({ ...cat, enabled: v });
                }}
              />
            </View>

            <View style={styles.rowBetween}>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>Daily budget</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => void handleAdjustCategoryLimit(cat, -5)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Minus size={14} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepValue, { color: palette.text }]}>
                  {formatDurationCompact(cat.dailyLimitMinutes)}
                </Text>
                <Pressable
                  onPress={() => void handleAdjustCategoryLimit(cat, 5)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Plus size={14} color={palette.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 }}>
                <Pressable
                  onPress={() => void handleCycleCategoryDifficulty(cat)}
                  style={[styles.overrideChip, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Text style={[styles.overrideText, { color: palette.textSecondary }]}>
                    Pace:{' '}
                    {cat.difficultyOverride
                      ? cat.difficultyOverride.toUpperCase()
                      : `Auto (${preferences.globalDifficulty.toUpperCase()})`}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    if (guardEditLock()) return;
                    const nextCap =
                      cat.sessionCapMinutes === null
                        ? 10
                        : cat.sessionCapMinutes === 10
                          ? 20
                          : null;
                    void saveCategory({ ...cat, sessionCapMinutes: nextCap });
                  }}
                  style={[
                    styles.overrideChip,
                    {
                      backgroundColor:
                        cat.sessionCapMinutes !== null ? palette.primarySoft : palette.surfaceSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.overrideText,
                      {
                        color:
                          cat.sessionCapMinutes !== null ? palette.primary : palette.textSecondary,
                      },
                    ]}
                  >
                    {cat.sessionCapMinutes ? `Cap: ${cat.sessionCapMinutes}m` : 'No Cap'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    if (cat.mindfulLaunchPause && guardEditLock()) return;
                    void saveCategory({ ...cat, mindfulLaunchPause: !cat.mindfulLaunchPause });
                  }}
                  style={[
                    styles.overrideChip,
                    {
                      backgroundColor: cat.mindfulLaunchPause
                        ? palette.accentSoft
                        : palette.surfaceSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.overrideText,
                      {
                        color: cat.mindfulLaunchPause ? palette.accent : palette.textSecondary,
                      },
                    ]}
                  >
                    {cat.mindfulLaunchPause ? '5s Pause: ON' : '5s Pause: OFF'}
                  </Text>
                </Pressable>
              </View>

              {categories.length > 1 ? (
                <Pressable
                  onPress={() => {
                    if (guardEditLock()) return;
                    void removeCategory(cat.id);
                  }}
                >
                  <Trash2 size={16} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </CozyCard>
        ))}
      </View>

      {/* Tracked Apps Section */}
      <SectionHeader
        title="Tracked Apps"
        subtitle={
          isPro
            ? `${apps.length} apps tracked locally`
            : `${apps.length}/${FREE_TIER_LIMITS.maxApps} free tracked apps`
        }
        action={
          <CozyButton
            label="Add App"
            compact
            icon={<Plus size={14} color={palette.primaryText} />}
            onPress={() => {
              if (!canAddTrackedApp(apps.length, isPro)) {
                openPaywall('Track unlimited apps with Stillness Pro.');
                return;
              }
              setTargetCategoryId(categories[0]?.id ?? 'cat-social');
              setShowAppPicker(true);
            }}
          />
        }
      />

      {apps.length === 0 ? (
        <CozyCard>
          <Text style={[styles.helperText, { color: palette.textMuted }]}>
            No apps added yet. Tap “Add App” to pick distracting apps from your phone.
          </Text>
        </CozyCard>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          {apps.map((rule) => {
            const cat = categories.find((c) => c.id === rule.categoryId);
            return (
              <CozyCard key={rule.id} style={{ gap: 10, paddingVertical: Spacing.md }}>
                <View style={styles.rowBetween}>
                  <View style={styles.appRowIdentity}>
                    <AppIconAvatar
                      appName={rule.appName}
                      iconUri={appIconsByPackage[rule.packageName]}
                      size={36}
                      accentColor={cat?.color}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemName, { color: palette.text }]}>{rule.appName}</Text>
                      <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                        {cat ? cat.name : 'Uncategorized'} ·{' '}
                        {rule.dailyLimitMinutes
                          ? `Own cap: ${formatDurationCompact(rule.dailyLimitMinutes)}`
                          : 'Uses category budget'}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => {
                      if (guardEditLock()) return;
                      void removeAppRule(rule.id);
                    }}
                  >
                    <Trash2 size={16} color={palette.textMuted} />
                  </Pressable>
                </View>

                <View style={styles.rowBetween}>
                  <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                    Individual cap
                  </Text>
                  <View style={styles.stepper}>
                    <Pressable
                      onPress={() => {
                        const next =
                          rule.dailyLimitMinutes === null
                            ? null
                            : rule.dailyLimitMinutes <= 10
                              ? null
                              : rule.dailyLimitMinutes - 5;
                        void saveAppRule({ ...rule, dailyLimitMinutes: next });
                      }}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                    >
                      <Minus size={14} color={palette.text} />
                    </Pressable>
                    <Text style={[styles.stepValue, { color: palette.text }]}>
                      {rule.dailyLimitMinutes ? `${rule.dailyLimitMinutes}m` : 'Pool'}
                    </Text>
                    <Pressable
                      onPress={() => {
                        if (guardEditLock()) return;
                        const next =
                          rule.dailyLimitMinutes === null ? 15 : rule.dailyLimitMinutes + 5;
                        void saveAppRule({ ...rule, dailyLimitMinutes: next });
                      }}
                      style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                    >
                      <Plus size={14} color={palette.text} />
                    </Pressable>
                  </View>
                </View>
              </CozyCard>
            );
          })}
        </View>
      )}

      {/* Time-of-Day Schedules */}
      <SectionHeader
        title="Time Schedules"
        subtitle={
          isPro
            ? `${schedules.length} schedules`
            : `${schedules.length}/${FREE_TIER_LIMITS.maxSchedules} free schedule`
        }
        action={
          <CozyButton
            label="Add"
            compact
            icon={<Clock size={14} color={palette.primaryText} />}
            onPress={() => {
              if (!canAddSchedule(schedules.length, isPro)) {
                openPaywall('Create unlimited time-of-day schedules with Stillness Pro.');
                return;
              }
              setShowAddSchedule(true);
            }}
          />
        }
      />

      <View style={{ gap: Spacing.sm }}>
        {schedules.map((s) => (
          <CozyCard key={s.id} style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.itemName, { color: palette.text }]}>{s.name}</Text>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                {formatMinutesToClock(s.startMinute)} – {formatMinutesToClock(s.endMinute)} ·{' '}
                {s.difficulty.toUpperCase()}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Switch
                value={s.enabled}
                trackColor={{ false: palette.border, true: palette.primary }}
                thumbColor={palette.surfaceElevated}
                onValueChange={(v) => {
                  if (!v && guardEditLock()) return;
                  void saveSchedule({ ...s, enabled: v });
                }}
              />
              <Pressable
                onPress={() => {
                  if (guardEditLock()) return;
                  void removeSchedule(s.id);
                }}
              >
                <Trash2 size={16} color={palette.textMuted} />
              </Pressable>
            </View>
          </CozyCard>
        ))}
      </View>

      {/* Add Category Modal */}
      <Modal visible={showAddCategory} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <CozyCard elevated style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>New Category</Text>
              <Pressable onPress={() => setShowAddCategory(false)}>
                <X size={20} color={palette.textMuted} />
              </Pressable>
            </View>
            <TextInput
              placeholder="e.g., News, Shopping, Comics"
              placeholderTextColor={palette.textMuted}
              value={newCatName}
              onChangeText={setNewCatName}
              style={[
                styles.input,
                { backgroundColor: palette.surfaceSubtle, color: palette.text, borderColor: palette.border },
              ]}
            />
            <View style={styles.rowBetween}>
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>Daily budget</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setNewCatLimit((m) => Math.max(5, m - 5))}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Minus size={14} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepValue, { color: palette.text }]}>{newCatLimit}m</Text>
                <Pressable
                  onPress={() => setNewCatLimit((m) => Math.min(240, m + 5))}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Plus size={14} color={palette.text} />
                </Pressable>
              </View>
            </View>
            <CozyButton label="Create Category" onPress={() => void handleCreateCategory()} />
          </CozyCard>
        </View>
      </Modal>

      {/* App Picker Modal */}
      <Modal visible={showAppPicker} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.pickerSheet, { backgroundColor: palette.background }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.screenTitle, { color: palette.text }]}>Add App</Text>
            <Pressable onPress={() => setShowAppPicker(false)}>
              <X size={22} color={palette.text} />
            </Pressable>
          </View>

          <View style={styles.catPickRow}>
            {categories.map((c) => {
              const selected = c.id === targetCategoryId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setTargetCategoryId(c.id)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: selected ? palette.primary : palette.surface,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? palette.primaryText : palette.text,
                      fontWeight: '600',
                      fontSize: 13,
                    }}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[
              styles.searchWrap,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Search size={16} color={palette.textMuted} />
            <TextInput
              placeholder="Search installed apps..."
              placeholderTextColor={palette.textMuted}
              value={appSearch}
              onChangeText={setAppSearch}
              style={{ flex: 1, color: palette.text, fontSize: 15 }}
            />
          </View>

          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 40 }}>
            {filteredInstalled.map((app) => (
              <Pressable
                key={app.packageName}
                onPress={async () => {
                  await saveAppRule({
                    id: `app-${app.packageName}`,
                    packageName: app.packageName,
                    appName: app.appName,
                    categoryId: targetCategoryId,
                    dailyLimitMinutes: null,
                    enabled: true,
                  });
                  setShowAppPicker(false);
                }}
              >
                <CozyCard style={styles.rowBetween}>
                  <View style={styles.appRowIdentity}>
                    <AppIconAvatar
                      appName={app.appName}
                      iconUri={app.iconUri}
                      size={38}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemName, { color: palette.text }]}>{app.appName}</Text>
                      <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                        {app.packageName}
                      </Text>
                    </View>
                  </View>
                  <Plus size={18} color={palette.primary} />
                </CozyCard>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* Add Schedule Modal */}
      <Modal visible={showAddSchedule} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <CozyCard elevated style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>New Time Schedule</Text>
              <Pressable onPress={() => setShowAddSchedule(false)}>
                <X size={20} color={palette.textMuted} />
              </Pressable>
            </View>
            <TextInput
              placeholder="e.g., Morning Calm, Study Focus"
              placeholderTextColor={palette.textMuted}
              value={schedName}
              onChangeText={setSchedName}
              style={[
                styles.input,
                { backgroundColor: palette.surfaceSubtle, color: palette.text, borderColor: palette.border },
              ]}
            />
            <View style={styles.rowBetween}>
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>Start Hour</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setSchedStartHour((h) => (h + 23) % 24)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Minus size={14} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepValue, { color: palette.text }]}>
                  {formatMinutesToClock(schedStartHour * 60)}
                </Text>
                <Pressable
                  onPress={() => setSchedStartHour((h) => (h + 1) % 24)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Plus size={14} color={palette.text} />
                </Pressable>
              </View>
            </View>
            <View style={styles.rowBetween}>
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>End Hour</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setSchedEndHour((h) => (h + 23) % 24)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Minus size={14} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepValue, { color: palette.text }]}>
                  {formatMinutesToClock(schedEndHour * 60)}
                </Text>
                <Pressable
                  onPress={() => setSchedEndHour((h) => (h + 1) % 24)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Plus size={14} color={palette.text} />
                </Pressable>
              </View>
            </View>
            <CozyButton label="Save Schedule" onPress={() => void handleCreateSchedule()} />
          </CozyCard>
        </View>
      </Modal>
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
  segmented: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  segInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  catTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
  },
  appRowIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  labelSmall: {
    fontSize: 13,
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
    minWidth: 52,
    textAlign: 'center',
  },
  overrideChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  overrideText: {
    fontSize: 12,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    gap: Spacing.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  pickerSheet: {
    flex: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  catPickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
