import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, CheckCircle2, ShieldCheck } from 'lucide-react-native';

import { AppIconAvatar } from '@/components/cozy/AppIconAvatar';
import { BreathingOrb } from '@/components/cozy/BreathingOrb';
import { CozyButton, CozyCard, CozyScreen } from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { ScreenTimeBridge } from '@/services/screenTimeBridge';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { DifficultyLevel, FREE_TIER_LIMITS, InstalledAppInfo } from '@/types/stillness';

function guessCategoryId(app: InstalledAppInfo): string {
  const lower = `${app.packageName} ${app.appName}`.toLowerCase();
  if (app.categoryHint === 'games' || lower.includes('game') || lower.includes('clash') || lower.includes('roblox')) {
    return 'cat-games';
  }
  if (app.categoryHint === 'video' || lower.includes('youtube') || lower.includes('tiktok') || lower.includes('musically')) {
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
  const [pace, setPace] = useState<DifficultyLevel>('medium');
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [finishing, setFinishing] = useState(false);

  const visibleApps = useMemo(() => installedApps.slice(0, 16), [installedApps]);
  const maxApps = isPro ? 99 : FREE_TIER_LIMITS.maxApps;

  const toggleApp = (pkg: string) => {
    setSelectedPackages((prev) => {
      if (prev.includes(pkg)) return prev.filter((p) => p !== pkg);
      if (prev.length >= maxApps) return prev;
      return [...prev, pkg];
    });
  };

  const finish = async () => {
    setFinishing(true);
    try {
      for (const pkg of selectedPackages) {
        const info = installedApps.find((a) => a.packageName === pkg);
        if (!info) continue;
        await saveAppRule({
          id: `app-${info.packageName}`,
          packageName: info.packageName,
          appName: info.appName,
          categoryId: guessCategoryId(info),
          dailyLimitMinutes: null,
          enabled: true,
        });
      }
      await updatePreferences({
        globalDifficulty: pace === 'hard' && !isPro ? 'medium' : pace,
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
    <CozyScreen scroll={false} contentStyle={{ paddingBottom: 24 }}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {step === 0 ? (
          <View style={styles.center}>
            <BreathingOrb size={126} label="Stillness" sublabel="less scroll · more life" />
            <Text style={[styles.heroTitle, { color: palette.text }]}>
              Simple app limits,{'\n'}zero data collected.
            </Text>

            <View style={[styles.pledgeRow, { backgroundColor: palette.primarySoft }]}>
              <ShieldCheck size={16} color={palette.primary} />
              <Text style={[styles.pledgeText, { color: palette.primary }]}>
                No account needed. Everything stays privately on your phone.
              </Text>
            </View>

            <View style={{ width: '100%', gap: 8 }}>
              <Text style={[styles.label, { color: palette.textMuted }]}>Choose your pace</Text>
              {(
                [
                  { id: 'easy', title: 'Easy', desc: 'Gentle motivational notification' },
                  { id: 'medium', title: 'Medium (Recommended)', desc: '10-second breathing pause + quote' },
                  { id: 'hard', title: 'Hard (Pro)', desc: 'Strict shield back to home screen' },
                ] as const
              ).map((opt) => {
                const active = pace === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      if (opt.id === 'hard' && !isPro) {
                        openPaywall('Hard Mode is part of Stillness Pro.');
                        return;
                      }
                      setPace(opt.id);
                    }}
                  >
                    <CozyCard
                      style={{
                        paddingVertical: 14,
                        borderColor: active ? palette.primary : palette.border,
                        borderWidth: active ? 2 : 1,
                      }}
                    >
                      <Text style={[styles.choiceTitle, { color: palette.text }]}>{opt.title}</Text>
                      <Text style={[styles.choiceSub, { color: palette.textMuted }]}>{opt.desc}</Text>
                    </CozyCard>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={{ gap: Spacing.md, paddingTop: 12 }}>
            <Text style={[styles.stepTitle, { color: palette.text }]}>Quick Setup</Text>

            <CozyCard style={{ gap: 12 }}>
              <View style={styles.permRow}>
                <Text style={[styles.choiceTitle, { color: palette.text }]}>Usage Access</Text>
                {permissions.usageAccess ? (
                  <CheckCircle2 size={20} color={palette.primary} />
                ) : (
                  <CozyButton
                    label="Allow"
                    variant="secondary"
                    compact
                    onPress={async () => {
                      await ScreenTimeBridge.openUsageAccessSettings();
                      await refreshSystemState();
                    }}
                  />
                )}
              </View>
              <View style={styles.permRow}>
                <Text style={[styles.choiceTitle, { color: palette.text }]}>Display Over Apps</Text>
                {permissions.overlayPermission ? (
                  <CheckCircle2 size={20} color={palette.primary} />
                ) : (
                  <CozyButton
                    label="Allow"
                    variant="secondary"
                    compact
                    onPress={async () => {
                      await ScreenTimeBridge.openOverlaySettings();
                      await refreshSystemState();
                    }}
                  />
                )}
              </View>
            </CozyCard>

            <Text style={[styles.label, { color: palette.textMuted }]}>
              Pick apps to block ({selectedPackages.length}/{maxApps})
            </Text>
            <View style={styles.appGrid}>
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
                      style={{
                        color: active ? palette.primary : palette.text,
                        fontSize: 13,
                        fontWeight: '600',
                        maxWidth: 120,
                      }}
                      numberOfLines={1}
                    >
                      {app.appName}
                    </Text>
                    {active ? <Check size={13} color={palette.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step === 1 ? (
          <CozyButton label="Back" variant="ghost" onPress={() => setStep(0)} style={{ flex: 0.4 }} />
        ) : null}
        <CozyButton
          label={step === 0 ? 'Continue' : finishing ? 'Starting...' : 'Start Stillness'}
          disabled={finishing}
          onPress={() => (step === 0 ? setStep(1) : void finish())}
          style={{ flex: 1 }}
        />
      </View>
    </CozyScreen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: 24,
  },
  center: {
    alignItems: 'center',
    gap: 18,
    paddingTop: 20,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  pledgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.md,
  },
  pledgeText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  choiceTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  choiceSub: {
    fontSize: 12,
    marginTop: 2,
  },
  stepTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  appGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  appPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
  },
});
