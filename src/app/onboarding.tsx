import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bell,
  Check,
  CheckCircle2,
  Eye,
  Layers,
  Lock,
  ShieldCheck,
} from 'lucide-react-native';

import { AppIconAvatar } from '@/components/cozy/AppIconAvatar';
import { BreathingOrb } from '@/components/cozy/BreathingOrb';
import { CozyBadge, CozyButton, CozyCard, CozyScreen } from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { ScreenTimeBridge } from '@/services/screenTimeBridge';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { DifficultyLevel, FREE_TIER_LIMITS, InstalledAppInfo } from '@/types/stillness';

const DIFFICULTY_OPTIONS: {
  id: DifficultyLevel;
  title: string;
  tagline: string;
  desc: string;
  badge: string;
  proOnly?: boolean;
}[] = [
  {
    id: 'easy',
    title: 'Easy · Gentle Nudge',
    tagline: 'Soft reminders with zero pressure',
    desc: 'Sends a warm motivational notification & offline idea when you hit your limit. Dismiss anytime.',
    badge: 'Free',
  },
  {
    id: 'medium',
    title: 'Medium · Mindful Friction',
    tagline: 'Recommended for breaking scrolling loops',
    desc: 'Opens a cozy full-screen pause with a quote and a calm 10-second breathing timer before snoozing.',
    badge: 'Recommended',
  },
  {
    id: 'hard',
    title: 'Hard · Monk Mode',
    tagline: 'Strict shield + edit cooldown',
    desc: 'Returns you to your home screen once time is up and locks rule edits behind a cooldown.',
    badge: 'Pro',
    proOnly: true,
  },
];

function guessCategoryId(app: InstalledAppInfo): string {
  const lower = `${app.packageName} ${app.appName}`.toLowerCase();
  if (
    app.categoryHint === 'games' ||
    lower.includes('game') ||
    lower.includes('clash') ||
    lower.includes('roblox') ||
    lower.includes('brawl') ||
    lower.includes('pubg') ||
    lower.includes('minecraft')
  ) {
    return 'cat-games';
  }
  if (
    app.categoryHint === 'video' ||
    lower.includes('youtube') ||
    lower.includes('musically') ||
    lower.includes('tiktok') ||
    lower.includes('twitch') ||
    lower.includes('netflix')
  ) {
    return 'cat-video';
  }
  return 'cat-social';
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { palette } = useCozyTheme();
  const {
    installedApps,
    permissions,
    isPro,
    refreshSystemState,
    updatePreferences,
    saveAppRule,
    toggleMonitoringService,
    openPaywall,
  } = useStillness();

  const [step, setStep] = useState(0);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>('medium');
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [finishing, setFinishing] = useState(false);

  const visibleApps = useMemo(() => installedApps.slice(0, 18), [installedApps]);
  const maxApps = isPro ? 99 : FREE_TIER_LIMITS.maxApps;

  const toggleApp = (pkg: string) => {
    setSelectedPackages((prev) => {
      if (prev.includes(pkg)) return prev.filter((p) => p !== pkg);
      if (prev.length >= maxApps) return prev;
      return [...prev, pkg];
    });
  };

  const finishOnboarding = async () => {
    setFinishing(true);
    try {
      for (const pkg of selectedPackages) {
        const info = installedApps.find((a) => a.packageName === pkg);
        if (!info) continue;
        await saveAppRule({
          id: `app-${pkg}`,
          packageName: info.packageName,
          appName: info.appName,
          categoryId: guessCategoryId(info),
          dailyLimitMinutes: null,
          enabled: true,
        });
      }

      const safeDifficulty: DifficultyLevel =
        selectedDifficulty === 'hard' && !isPro ? 'medium' : selectedDifficulty;

      await updatePreferences({
        globalDifficulty: safeDifficulty,
        onboardingCompleted: true,
        monitorEnabled: true,
      });

      if (Platform.OS === 'android') {
        await toggleMonitoringService(true);
      }

      router.replace('/(tabs)');
    } finally {
      setFinishing(false);
    }
  };

  return (
    <CozyScreen scroll={false} contentStyle={styles.wrapper}>
      {/* Step Dots */}
      <View style={styles.dotsRow}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                width: i === step ? 28 : 8,
                backgroundColor: i <= step ? palette.primary : palette.border,
              },
            ]}
          />
        ))}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.stepScroll}
        showsVerticalScrollIndicator={false}
      >
        {step === 0 ? (
          <View style={styles.centerStep}>
            <BreathingOrb size={136} label="Stillness" sublabel="take back your calm" />
            <Text style={[styles.heroTitle, { color: palette.text }]}>
              Less endless scrolling.{'\n'}More real life.
            </Text>
            <Text style={[styles.heroBody, { color: palette.textSecondary }]}>
              Stillness quietly tracks the apps you choose in the background and gently reminds you
              to pause when your daily budget runs out.
            </Text>

            <CozyCard style={{ width: '100%', gap: 12 }}>
              <View style={styles.pledgeHeader}>
                <ShieldCheck size={20} color={palette.primary} />
                <Text style={[styles.pledgeTitle, { color: palette.text }]}>
                  Our Zero-Data Privacy Pledge
                </Text>
              </View>
              <Text style={[styles.pledgeLine, { color: palette.textSecondary }]}>
                • No account or login required.
              </Text>
              <Text style={[styles.pledgeLine, { color: palette.textSecondary }]}>
                • Your app usage stays 100% on your phone—never uploaded or sold.
              </Text>
              <Text style={[styles.pledgeLine, { color: palette.textSecondary }]}>
                • Even the AI Coach only sees what you explicitly type.
              </Text>
            </CozyCard>
          </View>
        ) : null}

        {step === 1 ? (
          <View style={styles.stepBody}>
            <CozyBadge label="Step 2 of 4" tone="primary" />
            <Text style={[styles.stepTitle, { color: palette.text }]}>
              Choose your starting pace
            </Text>
            <Text style={[styles.stepSub, { color: palette.textSecondary }]}>
              You can change this anytime—or customize a different level for individual categories
              like Games vs. Social Media.
            </Text>

            <View style={{ gap: Spacing.md }}>
              {DIFFICULTY_OPTIONS.map((opt) => {
                const selected = selectedDifficulty === opt.id;
                const locked = opt.proOnly && !isPro;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      if (locked) {
                        openPaywall('Hard Mode is part of Stillness Pro.');
                        return;
                      }
                      setSelectedDifficulty(opt.id);
                    }}
                  >
                    <CozyCard
                      elevated={selected}
                      style={[
                        styles.choiceCard,
                        {
                          borderColor: selected ? palette.primary : palette.border,
                          borderWidth: selected ? 2 : 1,
                        },
                      ]}
                    >
                      <View style={styles.choiceTop}>
                        <Text style={[styles.choiceTitle, { color: palette.text }]}>
                          {opt.title}
                        </Text>
                        <CozyBadge
                          label={locked ? 'Pro' : opt.badge}
                          tone={locked ? 'accent' : selected ? 'primary' : 'neutral'}
                        />
                      </View>
                      <Text style={[styles.choiceTag, { color: palette.primary }]}>
                        {opt.tagline}
                      </Text>
                      <Text style={[styles.choiceDesc, { color: palette.textSecondary }]}>
                        {opt.desc}
                      </Text>
                    </CozyCard>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.stepBody}>
            <CozyBadge label="Step 3 of 4" tone="primary" />
            <Text style={[styles.stepTitle, { color: palette.text }]}>
              Enable on-device permissions
            </Text>
            <Text style={[styles.stepSub, { color: palette.textSecondary }]}>
              Android requires explicit permissions so Stillness can count app time locally and show
              your cozy pause screen.
            </Text>

            <CozyCard style={{ gap: Spacing.md }}>
              <PermissionRow
                icon={<Eye size={18} color={palette.primary} />}
                title="Usage Access"
                desc="Counts minutes spent in your chosen apps locally."
                granted={permissions.usageAccess}
                actionLabel="Open Settings"
                onPress={async () => {
                  await ScreenTimeBridge.openUsageAccessSettings();
                  await refreshSystemState();
                }}
              />
              <View style={[styles.divider, { backgroundColor: palette.border }]} />
              <PermissionRow
                icon={<Layers size={18} color={palette.accent} />}
                title="Display Over Other Apps"
                desc="Shows the warm breathing overlay in Medium & Hard mode."
                granted={permissions.overlayPermission}
                actionLabel="Allow Overlay"
                onPress={async () => {
                  await ScreenTimeBridge.openOverlaySettings();
                  await refreshSystemState();
                }}
              />
              <View style={[styles.divider, { backgroundColor: palette.border }]} />
              <PermissionRow
                icon={<Bell size={18} color={palette.warning} />}
                title="Notifications"
                desc="Delivers gentle quotes in Easy mode & keeps background tracking alive."
                granted={permissions.notifications}
                actionLabel="Allow"
                onPress={async () => {
                  await ScreenTimeBridge.requestNotificationPermission();
                  await refreshSystemState();
                }}
              />
            </CozyCard>

            <CozyButton
              label="Re-check Permissions"
              variant="secondary"
              compact
              onPress={() => void refreshSystemState()}
            />

            {Platform.OS !== 'android' ? (
              <Text style={[styles.noteText, { color: palette.textMuted }]}>
                Running outside an Android build right now — you can continue and explore everything
                in preview mode.
              </Text>
            ) : null}
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.stepBody}>
            <CozyBadge label="Step 4 of 4" tone="primary" />
            <Text style={[styles.stepTitle, { color: palette.text }]}>
              Pick apps you want to calm down
            </Text>
            <Text style={[styles.stepSub, { color: palette.textSecondary }]}>
              Select up to {maxApps} apps ({selectedPackages.length}/{maxApps} selected). We’ll
              organize them into starter categories you can customize anytime.
            </Text>

            <View style={styles.appChipsGrid}>
              {visibleApps.map((app) => {
                const active = selectedPackages.includes(app.packageName);
                return (
                  <Pressable
                    key={app.packageName}
                    onPress={() => toggleApp(app.packageName)}
                    style={[
                      styles.appPill,
                      {
                        backgroundColor: active ? palette.primarySoft : palette.surface,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <AppIconAvatar appName={app.appName} iconUri={app.iconUri} size={22} />
                    <Text
                      style={[
                        styles.appPillText,
                        { color: active ? palette.primary : palette.text },
                      ]}
                      numberOfLines={1}
                    >
                      {app.appName}
                    </Text>
                    {active ? <Check size={14} color={palette.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>

            {!isPro && selectedPackages.length >= FREE_TIER_LIMITS.maxApps ? (
              <Pressable
                onPress={() => openPaywall('Track unlimited apps & categories with Stillness Pro.')}
                style={[styles.upgradeHint, { backgroundColor: palette.accentSoft }]}
              >
                <Lock size={14} color={palette.accent} />
                <Text style={[styles.upgradeHintText, { color: palette.accent }]}>
                  Free plan tracks up to 5 apps. Tap to preview Pro for unlimited apps.
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {step > 0 ? (
          <CozyButton
            label="Back"
            variant="ghost"
            onPress={() => setStep((s) => Math.max(0, s - 1))}
            style={{ flex: 0.42 }}
          />
        ) : null}
        <CozyButton
          label={
            step < 3 ? 'Continue' : finishing ? 'Starting Stillness...' : 'Enter Stillness'
          }
          disabled={finishing}
          onPress={() => {
            if (step < 3) setStep((s) => s + 1);
            else void finishOnboarding();
          }}
          style={{ flex: 1 }}
        />
      </View>
    </CozyScreen>
  );
}

function PermissionRow({
  icon,
  title,
  desc,
  granted,
  actionLabel,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  granted: boolean;
  actionLabel: string;
  onPress: () => void;
}) {
  const { palette } = useCozyTheme();
  return (
    <View style={styles.permRow}>
      <View style={[styles.permIcon, { backgroundColor: palette.surfaceSubtle }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.permTitle, { color: palette.text }]}>{title}</Text>
        <Text style={[styles.permDesc, { color: palette.textMuted }]}>{desc}</Text>
      </View>
      {granted ? (
        <CheckCircle2 size={22} color={palette.primary} />
      ) : (
        <CozyButton label={actionLabel} variant="secondary" compact onPress={onPress} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingBottom: 24,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: Spacing.md,
  },
  dot: {
    height: 8,
    borderRadius: Radii.pill,
  },
  stepScroll: {
    paddingBottom: 24,
  },
  centerStep: {
    alignItems: 'center',
    gap: Spacing.lg,
    paddingTop: Spacing.md,
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.6,
    lineHeight: 38,
  },
  heroBody: {
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  pledgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pledgeTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  pledgeLine: {
    fontSize: 14,
    lineHeight: 21,
  },
  stepBody: {
    gap: Spacing.md,
    paddingTop: Spacing.sm,
  },
  stepTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  stepSub: {
    fontSize: 15,
    lineHeight: 22,
  },
  choiceCard: {
    gap: 6,
  },
  choiceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  choiceTitle: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  choiceTag: {
    fontSize: 13,
    fontWeight: '600',
  },
  choiceDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  permIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  permDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  divider: {
    height: 1,
    width: '100%',
  },
  noteText: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  appChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  appPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  appPillText: {
    fontSize: 14,
    fontWeight: '600',
    maxWidth: 140,
  },
  upgradeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  upgradeHintText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.md,
  },
});
