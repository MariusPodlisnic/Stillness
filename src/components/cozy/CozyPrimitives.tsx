import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { DifficultyLevel } from '@/types/stillness';

export function CozyScreen({
  children,
  scroll = true,
  contentStyle,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { palette } = useCozyTheme();

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[styles.scrollContent, contentStyle]}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flexContent, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function CozyCard({
  children,
  style,
  elevated = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
}) {
  const { palette } = useCozyTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? palette.surfaceElevated : palette.surface,
          borderColor: palette.border,
          shadowColor: palette.shadow,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function CozyButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  compact = false,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger';
  disabled?: boolean;
  compact?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useCozyTheme();

  const bgMap = {
    primary: palette.primary,
    secondary: palette.surfaceSubtle,
    accent: palette.accent,
    ghost: 'transparent',
    danger: palette.dangerSoft,
  };

  const fgMap = {
    primary: palette.primaryText,
    secondary: palette.text,
    accent: palette.primaryText,
    ghost: palette.primary,
    danger: palette.danger,
  };

  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: bgMap[variant],
          borderColor: variant === 'ghost' ? palette.border : 'transparent',
          borderWidth: variant === 'ghost' ? 1 : 0,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text style={[styles.buttonText, compact && styles.buttonTextCompact, { color: fgMap[variant] }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function CozyBadge({
  label,
  tone = 'primary',
}: {
  label: string;
  tone?: 'primary' | 'accent' | 'warning' | 'danger' | 'neutral';
}) {
  const { palette } = useCozyTheme();

  const bg = {
    primary: palette.primarySoft,
    accent: palette.accentSoft,
    warning: palette.warningSoft,
    danger: palette.dangerSoft,
    neutral: palette.surfaceSubtle,
  }[tone];

  const fg = {
    primary: palette.primary,
    accent: palette.accent,
    warning: palette.warning,
    danger: palette.danger,
    neutral: palette.textSecondary,
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function DifficultyBadge({ level }: { level: DifficultyLevel }) {
  if (level === 'easy') return <CozyBadge label="Easy · Gentle" tone="primary" />;
  if (level === 'medium') return <CozyBadge label="Medium · Mindful" tone="warning" />;
  return <CozyBadge label="Hard · Monk" tone="danger" />;
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const { palette } = useCozyTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: palette.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

export function CozyProgressBar({
  progress,
  color,
  height = 8,
}: {
  progress: number;
  color?: string;
  height?: number;
}) {
  const { palette } = useCozyTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const fillColor =
    color ?? (progress >= 1 ? palette.danger : progress >= 0.8 ? palette.warning : palette.primary);

  return (
    <View style={[styles.progressTrack, { height, backgroundColor: palette.surfaceSubtle }]}>
      <View
        style={[
          styles.progressFill,
          {
            width: `${Math.round(clamped * 100)}%`,
            backgroundColor: fillColor,
            height,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 110,
    gap: Spacing.md,
  },
  flexContent: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 16,
    elevation: 2,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: Radii.md,
  },
  buttonCompact: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: Radii.sm,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  buttonTextCompact: {
    fontSize: 13,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  progressTrack: {
    width: '100%',
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  progressFill: {
    borderRadius: Radii.pill,
  },
});
