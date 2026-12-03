import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Leaf } from 'lucide-react-native';

import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { DifficultyLevel } from '@/types/stillness';

import { BreathingOrb } from './BreathingOrb';
import { CozyBadge, CozyButton, CozyCard } from './CozyPrimitives';

export function InterventionPreviewModal({
  visible,
  difficulty,
  appName,
  quoteText,
  quoteAuthor,
  swapIdea,
  onClose,
}: {
  visible: boolean;
  difficulty: DifficultyLevel;
  appName: string;
  quoteText: string;
  quoteAuthor: string;
  swapIdea: string;
  onClose: () => void;
}) {
  const { palette } = useCozyTheme();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!visible || difficulty !== 'medium') return;
    const start = Date.now();
    const timer = setInterval(() => {
      const secs = Math.floor((Date.now() - start) / 1000);
      setElapsedSeconds(secs);
    }, 250);
    return () => {
      clearInterval(timer);
      setElapsedSeconds(0);
    };
  }, [visible, difficulty]);

  const countdown = visible && difficulty === 'medium' ? Math.max(0, 10 - elapsedSeconds) : 0;

  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: palette.background }]}>
        <CozyBadge
          label={
            difficulty === 'easy'
              ? 'Easy · Gentle Nudge Preview'
              : difficulty === 'medium'
                ? 'Medium · Mindful Pause Preview'
                : 'Hard · Monk Shield Preview'
          }
          tone={difficulty === 'hard' ? 'danger' : difficulty === 'medium' ? 'warning' : 'primary'}
        />

        <BreathingOrb
          size={130}
          label={difficulty === 'medium' && countdown > 0 ? `${countdown}s` : 'Breathe'}
          sublabel={
            difficulty === 'medium' && countdown > 0 ? 'pause slowly' : `${appName} limit reached`
          }
        />

        <View style={styles.quoteBlock}>
          <Text style={[styles.quoteText, { color: palette.text }]}>“{quoteText}”</Text>
          <Text style={[styles.quoteAuthor, { color: palette.textMuted }]}>— {quoteAuthor}</Text>
        </View>

        <CozyCard style={styles.swapCard}>
          <View style={styles.swapHeader}>
            <Leaf size={16} color={palette.primary} />
            <Text style={[styles.swapLabel, { color: palette.primary }]}>Instead of scrolling</Text>
          </View>
          <Text style={[styles.swapIdea, { color: palette.text }]}>{swapIdea}</Text>
        </CozyCard>

        <View style={styles.actions}>
          <CozyButton label="Return to Calm (Close App)" onPress={onClose} />
          {difficulty === 'easy' ? (
            <CozyButton label="Keep Using (Easy Mode)" variant="ghost" onPress={onClose} />
          ) : null}
          {difficulty === 'medium' ? (
            <CozyButton
              label={countdown > 0 ? `Snooze unlocks in ${countdown}s...` : 'Allow 5 More Minutes'}
              variant="secondary"
              disabled={countdown > 0}
              onPress={onClose}
            />
          ) : null}
          {difficulty === 'hard' ? (
            <Text style={[styles.hardNote, { color: palette.textMuted }]}>
              Hard Mode is active — on Android this shield returns you straight to your home screen.
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 56,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quoteBlock: {
    gap: 10,
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
  },
  quoteText: {
    fontSize: 20,
    lineHeight: 30,
    fontWeight: '600',
    textAlign: 'center',
  },
  quoteAuthor: {
    fontSize: 14,
    fontWeight: '500',
  },
  swapCard: {
    width: '100%',
    gap: 6,
    borderRadius: Radii.lg,
  },
  swapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swapLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  swapIdea: {
    fontSize: 15,
    lineHeight: 22,
  },
  actions: {
    width: '100%',
    gap: 10,
  },
  hardNote: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
