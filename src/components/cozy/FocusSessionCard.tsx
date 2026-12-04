import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, Flame, Shield, Square, Timer } from 'lucide-react-native';

import { useStillness } from '@/context/StillnessContext';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';

import { CozyBadge, CozyButton, CozyCard, CozyProgressBar } from './CozyPrimitives';

const FOCUS_DURATIONS = [15, 25, 45, 60];
const FOCUS_LABELS = ['Deep Focus', 'Study', 'Reading', 'Unplug'];

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusSessionCard() {
  const { palette } = useCozyTheme();
  const { preferences, startFocusSession, endFocusSession } = useStillness();

  const [selectedDuration, setSelectedDuration] = useState(
    preferences.focusSessionDurationMinutes || 25
  );
  const [selectedLabel, setSelectedLabel] = useState(
    preferences.focusSessionLabel || 'Deep Focus'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const untilMs = preferences.focusSessionUntilMs;
  const isActive = untilMs !== null && untilMs > nowMs;

  useEffect(() => {
    if (untilMs === null) return;
    const interval = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= untilMs) {
        clearInterval(interval);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        void endFocusSession(true);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [untilMs, endFocusSession]);

  const remainingMs = isActive && untilMs ? Math.max(0, untilMs - nowMs) : 0;
  const totalMs = Math.max(1, preferences.focusSessionDurationMinutes * 60_000);
  const progress = isActive ? Math.max(0, Math.min(1, 1 - remainingMs / totalMs)) : 0;

  const handleStart = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setNowMs(Date.now());
    await startFocusSession(selectedDuration, selectedLabel);
  };

  const handleEndEarly = () => {
    Alert.alert(
      'End focus session early?',
      'Your normal category limits will resume right away.',
      [
        { text: 'Keep Focusing', style: 'cancel' },
        {
          text: 'End Session',
          style: 'destructive',
          onPress: () => void endFocusSession(false),
        },
      ]
    );
  };

  if (isActive) {
    return (
      <CozyCard
        elevated
        style={[
          styles.activeCard,
          { borderColor: palette.primary, borderWidth: 1.5 },
        ]}
      >
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <View style={[styles.iconWrap, { backgroundColor: palette.primarySoft }]}>
              <Shield size={16} color={palette.primary} />
            </View>
            <View>
              <Text style={[styles.eyebrow, { color: palette.primary }]}>FOCUS SESSION ACTIVE</Text>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {preferences.focusSessionLabel}
              </Text>
            </View>
          </View>
          <CozyBadge label="Shielding Apps" tone="primary" />
        </View>

        <View style={styles.timerCenter}>
          <Text style={[styles.countdownText, { color: palette.text }]}>
            {formatCountdown(remainingMs)}
          </Text>
          <Text style={[styles.timerSub, { color: palette.textMuted }]}>
            All tracked distracting apps are quietly paused
          </Text>
        </View>

        <CozyProgressBar progress={progress} color={palette.primary} height={8} />

        <CozyButton
          label="End Focus Early"
          variant="secondary"
          compact
          icon={<Square size={13} color={palette.text} />}
          onPress={handleEndEarly}
        />
      </CozyCard>
    );
  }

  return (
    <CozyCard style={{ gap: 12 }}>
      <View style={styles.rowBetween}>
        <View style={styles.titleRow}>
          <View style={[styles.iconWrap, { backgroundColor: palette.primarySoft }]}>
            <Timer size={16} color={palette.primary} />
          </View>
          <View>
            <Text style={[styles.cardTitle, { color: palette.text }]}>1-Tap Focus Session</Text>
            <Text style={[styles.cardSub, { color: palette.textMuted }]}>
              Temporarily shields all tracked apps
            </Text>
          </View>
        </View>
        {preferences.completedFocusSessions > 0 ? (
          <View style={[styles.donePill, { backgroundColor: palette.primarySoft }]}>
            <CheckCircle2 size={12} color={palette.primary} />
            <Text style={[styles.doneText, { color: palette.primary }]}>
              {preferences.completedFocusSessions}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Duration Pills */}
      <View style={styles.pillsRow}>
        {FOCUS_DURATIONS.map((mins) => {
          const selected = selectedDuration === mins;
          return (
            <Pressable
              key={mins}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedDuration(mins);
              }}
              style={[
                styles.durPill,
                {
                  backgroundColor: selected ? palette.primary : palette.surfaceSubtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.durText,
                  { color: selected ? palette.primaryText : palette.text },
                ]}
              >
                {mins}m
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Intent Label Chips */}
      <View style={styles.labelsRow}>
        {FOCUS_LABELS.map((label) => {
          const selected = selectedLabel === label;
          return (
            <Pressable
              key={label}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelectedLabel(label);
              }}
              style={[
                styles.labelChip,
                {
                  backgroundColor: selected ? palette.accentSoft : palette.surfaceSubtle,
                  borderColor: selected ? palette.accent : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.labelText,
                  { color: selected ? palette.accent : palette.textSecondary },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <CozyButton
        label={`Start ${selectedDuration}m ${selectedLabel}`}
        icon={<Flame size={15} color={palette.primaryText} />}
        onPress={() => void handleStart()}
      />
    </CozyCard>
  );
}

const styles = StyleSheet.create({
  activeCard: {
    gap: Spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 1,
  },
  donePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  doneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  timerCenter: {
    alignItems: 'center',
    paddingVertical: 6,
    gap: 4,
  },
  countdownText: {
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  timerSub: {
    fontSize: 12,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  durPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  durText: {
    fontSize: 14,
    fontWeight: '700',
  },
  labelsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  labelChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  labelText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
