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
import * as Haptics from 'expo-haptics';
import { Check, Clock, Lock, Minus, Pencil, Plus, Search, Trash2, X } from 'lucide-react-native';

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
import {
  CategoryRule,
  DifficultyLevel,
  FREE_TIER_LIMITS,
  TimeSchedule,
} from '@/types/stillness';

const CATEGORY_COLORS = ['#C67658', '#567461', '#C88D48', '#7A6F9B', '#4F7A8C'];
const APP_FILTER_TABS: { id: 'all' | 'social' | 'games' | 'video'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'social', label: 'Social' },
  { id: 'games', label: 'Games' },
  { id: 'video', label: 'Video' },
];
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatScheduleDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'Weekends';
  return sorted.map((d) => WEEKDAY_NAMES[d] ?? '').join(', ');
}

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
  const [appFilter, setAppFilter] = useState<'all' | 'social' | 'games' | 'video'>('all');
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [targetCategoryId, setTargetCategoryId] = useState<string>(categories[0]?.id ?? 'cat-social');

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schedName, setSchedName] = useState('');
  const [schedStartMinute, setSchedStartMinute] = useState(22 * 60);
  const [schedEndMinute, setSchedEndMinute] = useState(7 * 60 + 30);
  const [schedDays, setSchedDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [schedDifficulty, setSchedDifficulty] = useState<DifficultyLevel>('medium');
  const [schedCategoryIds, setSchedCategoryIds] = useState<string[]>([]);

  const lockRemaining = getHardModeLockRemainingMinutes(preferences);
  const remainingAppSlots = isPro ? 999 : Math.max(0, FREE_TIER_LIMITS.maxApps - apps.length);

  const filteredInstalled = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    const trackedSet = new Set(apps.map((a) => a.packageName));
    return installedApps.filter((a) => {
      if (trackedSet.has(a.packageName)) return false;
      if (appFilter !== 'all' && a.categoryHint !== appFilter) return false;
      if (!q) return true;
      return a.appName.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q);
    });
  }, [installedApps, apps, appSearch, appFilter]);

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

  const openNewScheduleModal = () => {
    if (!canAddSchedule(schedules.length, isPro)) {
      openPaywall('Create unlimited time-of-day schedules with Stillness Pro.');
      return;
    }
    setEditingScheduleId(null);
    setSchedName('');
    setSchedStartMinute(22 * 60);
    setSchedEndMinute(7 * 60 + 30);
    setSchedDays([0, 1, 2, 3, 4, 5, 6]);
    setSchedDifficulty(preferences.globalDifficulty === 'hard' && !isPro ? 'medium' : preferences.globalDifficulty);
    setSchedCategoryIds([]);
    setShowScheduleModal(true);
  };

  const openEditScheduleModal = (sched: TimeSchedule) => {
    if (guardEditLock()) return;
    setEditingScheduleId(sched.id);
    setSchedName(sched.name);
    setSchedStartMinute(sched.startMinute);
    setSchedEndMinute(sched.endMinute);
    setSchedDays(sched.daysOfWeek.length > 0 ? [...sched.daysOfWeek] : [0, 1, 2, 3, 4, 5, 6]);
    setSchedDifficulty(sched.difficulty);
    setSchedCategoryIds([...sched.categoryIds]);
    setShowScheduleModal(true);
  };

  const handleSaveSchedule = async () => {
    const trimmed = schedName.trim() || 'Focus Window';
    const safeDays = schedDays.length > 0 ? [...schedDays].sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
    const existing = editingScheduleId
      ? schedules.find((s) => s.id === editingScheduleId)
      : undefined;

    await saveSchedule({
      id: editingScheduleId ?? `sched-${Date.now()}`,
      name: trimmed,
      startMinute: schedStartMinute,
      endMinute: schedEndMinute,
      daysOfWeek: safeDays,
      categoryIds: schedCategoryIds,
      difficulty: schedDifficulty === 'hard' && !isPro ? 'medium' : schedDifficulty,
      enabled: existing ? existing.enabled : true,
    });
    setShowScheduleModal(false);
    setEditingScheduleId(null);
  };

  const togglePickerPackage = (pkg: string) => {
    void Haptics.selectionAsync();
    setSelectedPackages((prev) => {
      if (prev.includes(pkg)) return prev.filter((p) => p !== pkg);
      if (prev.length >= remainingAppSlots) {
        openPaywall('Track unlimited apps across all categories with Stillness Pro.');
        return prev;
      }
      return [...prev, pkg];
    });
  };

  const handleCommitSelectedApps = async () => {
    for (const pkg of selectedPackages) {
      const info = installedApps.find((a) => a.packageName === pkg);
      if (!info) continue;
      await saveAppRule({
        id: `app-${info.packageName}`,
        packageName: info.packageName,
        appName: info.appName,
        categoryId: targetCategoryId,
        dailyLimitMinutes: null,
        enabled: true,
      });
    }
    setSelectedPackages([]);
    setAppSearch('');
    setAppFilter('all');
    setShowAppPicker(false);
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
            label="Add Apps"
            compact
            icon={<Plus size={14} color={palette.primaryText} />}
            onPress={() => {
              if (!canAddTrackedApp(apps.length, isPro)) {
                openPaywall('Track unlimited apps with Stillness Pro.');
                return;
              }
              setTargetCategoryId(categories[0]?.id ?? 'cat-social');
              setSelectedPackages([]);
              setAppSearch('');
              setAppFilter('all');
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
                      <View style={styles.appMetaRow}>
                        <Pressable
                          onPress={() => {
                            if (categories.length === 0 || guardEditLock()) return;
                            const idx = categories.findIndex((c) => c.id === rule.categoryId);
                            const nextCat = categories[(idx + 1) % categories.length];
                            void Haptics.selectionAsync();
                            void saveAppRule({ ...rule, categoryId: nextCat.id });
                          }}
                          style={[
                            styles.miniCatChip,
                            { backgroundColor: cat ? `${cat.color}22` : palette.surfaceSubtle },
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniCatText,
                              { color: cat ? cat.color : palette.textSecondary },
                            ]}
                          >
                            {cat ? cat.name : 'Assign'} ↻
                          </Text>
                        </Pressable>
                        <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                          {rule.dailyLimitMinutes
                            ? `Cap ${formatDurationCompact(rule.dailyLimitMinutes)}`
                            : 'Shared pool'}
                        </Text>
                      </View>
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
            ? `${schedules.length} schedules · tap any to edit`
            : `${schedules.length}/${FREE_TIER_LIMITS.maxSchedules} free schedule · tap to edit`
        }
        action={
          <CozyButton
            label="Add"
            compact
            icon={<Clock size={14} color={palette.primaryText} />}
            onPress={openNewScheduleModal}
          />
        }
      />

      <View style={{ gap: Spacing.sm }}>
        {schedules.map((s) => {
          const scopeLabel =
            s.categoryIds.length === 0
              ? 'All categories'
              : categories
                  .filter((c) => s.categoryIds.includes(c.id))
                  .map((c) => c.name)
                  .join(', ') || 'All categories';
          return (
            <Pressable key={s.id} onPress={() => openEditScheduleModal(s)}>
              <CozyCard style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.itemName, { color: palette.text }]}>{s.name}</Text>
                    <Pencil size={12} color={palette.textMuted} />
                  </View>
                  <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                    {formatMinutesToClock(s.startMinute)} – {formatMinutesToClock(s.endMinute)} ·{' '}
                    {formatScheduleDays(s.daysOfWeek)}
                  </Text>
                  <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                    {scopeLabel} · {s.difficulty.toUpperCase()}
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
            </Pressable>
          );
        })}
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

      {/* Multi-Select App Picker Modal */}
      <Modal
        visible={showAppPicker}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowAppPicker(false)}
      >
        <View style={[styles.pickerSheet, { backgroundColor: palette.background }]}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={[styles.screenTitle, { color: palette.text }]}>Add Apps</Text>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                {isPro
                  ? `${selectedPackages.length} selected`
                  : `${selectedPackages.length}/${remainingAppSlots} free slots remaining`}
              </Text>
            </View>
            <Pressable onPress={() => setShowAppPicker(false)}>
              <X size={22} color={palette.text} />
            </Pressable>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[styles.labelSmall, { color: palette.textMuted }]}>Assign to category</Text>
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

          <View style={styles.filterTabsRow}>
            {APP_FILTER_TABS.map((tab) => {
              const active = appFilter === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setAppFilter(tab.id)}
                  style={[
                    styles.filterPill,
                    { backgroundColor: active ? palette.accentSoft : palette.surfaceSubtle },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? palette.accent : palette.textSecondary,
                    }}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 24 }}>
            {filteredInstalled.length === 0 ? (
              <CozyCard>
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  No matching apps in this filter. Try switching to “All” or clearing search.
                </Text>
              </CozyCard>
            ) : (
              filteredInstalled.map((app) => {
                const checked = selectedPackages.includes(app.packageName);
                return (
                  <Pressable
                    key={app.packageName}
                    onPress={() => togglePickerPackage(app.packageName)}
                  >
                    <CozyCard
                      style={[
                        styles.rowBetween,
                        {
                          borderColor: checked ? palette.primary : palette.border,
                          borderWidth: checked ? 1.5 : 1,
                        },
                      ]}
                    >
                      <View style={styles.appRowIdentity}>
                        <AppIconAvatar appName={app.appName} iconUri={app.iconUri} size={38} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.itemName, { color: palette.text }]}>
                            {app.appName}
                          </Text>
                          <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                            {app.packageName}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.checkBox,
                          {
                            backgroundColor: checked ? palette.primary : palette.surfaceSubtle,
                            borderColor: checked ? palette.primary : palette.border,
                          },
                        ]}
                      >
                        {checked ? <Check size={14} color={palette.primaryText} /> : null}
                      </View>
                    </CozyCard>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <CozyButton
            label={
              selectedPackages.length === 0
                ? 'Select apps above'
                : `Add ${selectedPackages.length} Selected ${
                    selectedPackages.length === 1 ? 'App' : 'Apps'
                  }`
            }
            disabled={selectedPackages.length === 0}
            onPress={() => void handleCommitSelectedApps()}
          />
        </View>
      </Modal>

      {/* Create / Edit Schedule Modal */}
      <Modal
        visible={showScheduleModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowScheduleModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <CozyCard elevated style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {editingScheduleId ? 'Edit Schedule' : 'New Time Schedule'}
              </Text>
              <Pressable onPress={() => setShowScheduleModal(false)}>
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
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>Start Time</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setSchedStartMinute((m) => (m - 30 + 1440) % 1440)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Minus size={14} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepValue, { color: palette.text, minWidth: 74 }]}>
                  {formatMinutesToClock(schedStartMinute)}
                </Text>
                <Pressable
                  onPress={() => setSchedStartMinute((m) => (m + 30) % 1440)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Plus size={14} color={palette.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.rowBetween}>
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>End Time</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setSchedEndMinute((m) => (m - 30 + 1440) % 1440)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Minus size={14} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepValue, { color: palette.text, minWidth: 74 }]}>
                  {formatMinutesToClock(schedEndMinute)}
                </Text>
                <Pressable
                  onPress={() => setSchedEndMinute((m) => (m + 30) % 1440)}
                  style={[styles.stepBtn, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Plus size={14} color={palette.text} />
                </Pressable>
              </View>
            </View>

            {/* Days of Week Picker */}
            <View style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>Days</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable onPress={() => setSchedDays([0, 1, 2, 3, 4, 5, 6])}>
                    <Text style={[styles.quickLink, { color: palette.primary }]}>All</Text>
                  </Pressable>
                  <Pressable onPress={() => setSchedDays([1, 2, 3, 4, 5])}>
                    <Text style={[styles.quickLink, { color: palette.primary }]}>Weekdays</Text>
                  </Pressable>
                  <Pressable onPress={() => setSchedDays([0, 6])}>
                    <Text style={[styles.quickLink, { color: palette.primary }]}>Weekends</Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.daysRow}>
                {WEEKDAY_LABELS.map((letter, idx) => {
                  const active = schedDays.includes(idx);
                  return (
                    <Pressable
                      key={`day-${idx}`}
                      onPress={() =>
                        setSchedDays((prev) =>
                          prev.includes(idx)
                            ? prev.length > 1
                              ? prev.filter((d) => d !== idx)
                              : prev
                            : [...prev, idx]
                        )
                      }
                      style={[
                        styles.dayDot,
                        { backgroundColor: active ? palette.primary : palette.surfaceSubtle },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? palette.primaryText : palette.textSecondary,
                        }}
                      >
                        {letter}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Schedule Pace */}
            <View style={{ gap: 6 }}>
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>Pace</Text>
              <View style={styles.segmented}>
                {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => {
                  const active = schedDifficulty === lvl;
                  const lockedPro = lvl === 'hard' && !isPro;
                  return (
                    <Pressable
                      key={lvl}
                      onPress={() => {
                        if (lockedPro) {
                          openPaywall('Hard Mode schedules are included in Stillness Pro.');
                          return;
                        }
                        setSchedDifficulty(lvl);
                      }}
                      style={[
                        styles.segmentBtn,
                        { backgroundColor: active ? palette.primary : palette.surfaceSubtle },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: active ? palette.primaryText : palette.text,
                        }}
                      >
                        {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Target Categories */}
            <View style={{ gap: 6 }}>
              <Text style={[styles.labelSmall, { color: palette.textSecondary }]}>
                Applies to ({schedCategoryIds.length === 0 ? 'All categories' : `${schedCategoryIds.length} selected`})
              </Text>
              <View style={styles.catPickRow}>
                {categories.map((c) => {
                  const selected = schedCategoryIds.includes(c.id);
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() =>
                        setSchedCategoryIds((prev) =>
                          prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: selected ? palette.accentSoft : palette.surfaceSubtle,
                          borderColor: selected ? palette.accent : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: selected ? palette.accent : palette.textSecondary,
                        }}
                      >
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <CozyButton
              label={editingScheduleId ? 'Save Changes' : 'Save Schedule'}
              onPress={() => void handleSaveSchedule()}
            />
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
  appMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  miniCatChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  miniCatText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterTabsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLink: {
    fontSize: 12,
    fontWeight: '700',
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayDot: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
