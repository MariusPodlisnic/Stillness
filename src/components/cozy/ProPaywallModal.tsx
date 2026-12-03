import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Check, Lock, ShieldCheck, Sparkles, X } from 'lucide-react-native';

import { useStillness } from '@/context/StillnessContext';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';

import { CozyBadge, CozyButton, CozyCard } from './CozyPrimitives';

const PRO_BENEFITS = [
  {
    title: 'AI Discipline Coach (Zero-Log)',
    desc: 'Tailored offline leisure swaps & private time-management guidance without ever sharing app usage.',
  },
  {
    title: 'Hard Mode (Monk Shield + Lock)',
    desc: 'Strict full-screen shield that sends you back home plus a cooldown timer against impulsive rule edits.',
  },
  {
    title: 'Unlimited Categories & Schedules',
    desc: 'Go beyond 3 categories, 5 apps, and 1 schedule with complete per-category customization.',
  },
  {
    title: 'Cozy Themes & Custom Quote Packs',
    desc: 'Unlock Sage Mist & Amber Dusk palettes plus unlimited personal notes to your future self.',
  },
];

export function ProPaywallModal() {
  const { palette } = useCozyTheme();
  const { paywallVisible, paywallReason, closePaywall, isPro, updatePreferences } = useStillness();

  return (
    <Modal
      visible={paywallVisible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={closePaywall}
    >
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <View style={styles.topRow}>
          <CozyBadge label="Stillness Pro" tone="accent" />
          <Pressable
            onPress={closePaywall}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSubtle }]}
          >
            <X size={18} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <View style={[styles.iconWrap, { backgroundColor: palette.accentSoft }]}>
              <Sparkles size={28} color={palette.accent} />
            </View>
            <Text style={[styles.title, { color: palette.text }]}>
              Deeper calm, zero tracking.
            </Text>
            <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
              {paywallReason ??
                'Upgrade to support independent privacy-first development and unlock the full Stillness toolkit.'}
            </Text>
          </View>

          <CozyCard style={{ gap: Spacing.md }}>
            {PRO_BENEFITS.map((item) => (
              <View key={item.title} style={styles.benefitRow}>
                <View style={[styles.checkCircle, { backgroundColor: palette.primarySoft }]}>
                  <Check size={14} color={palette.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.benefitTitle, { color: palette.text }]}>{item.title}</Text>
                  <Text style={[styles.benefitDesc, { color: palette.textMuted }]}>{item.desc}</Text>
                </View>
              </View>
            ))}
          </CozyCard>

          <View style={[styles.privacyStrip, { backgroundColor: palette.primarySoft }]}>
            <ShieldCheck size={18} color={palette.primary} />
            <Text style={[styles.privacyText, { color: palette.primary }]}>
              No account needed. Purchases link anonymously via Google Play / Apple ID (RevenueCat).
            </Text>
          </View>

          <View style={styles.planGrid}>
            <CozyCard
              elevated
              style={[styles.planCard, { borderColor: palette.primary, borderWidth: 2 }]}
            >
              <CozyBadge label="Best Value" tone="primary" />
              <Text style={[styles.planPrice, { color: palette.text }]}>$29.99 / yr</Text>
              <Text style={[styles.planSub, { color: palette.textMuted }]}>
                ~$2.50/month · 7-day free trial
              </Text>
            </CozyCard>
            <CozyCard style={styles.planCard}>
              <CozyBadge label="Flexible" tone="neutral" />
              <Text style={[styles.planPrice, { color: palette.text }]}>$4.99 / mo</Text>
              <Text style={[styles.planSub, { color: palette.textMuted }]}>Cancel anytime</Text>
            </CozyCard>
          </View>

          <CozyButton
            label={isPro ? 'Pro Preview Active — Close' : 'Enable Pro Preview (Local Dev)'}
            onPress={async () => {
              if (!isPro) {
                await updatePreferences({ devProOverride: true });
              }
              closePaywall();
            }}
          />

          <View style={styles.devNoteRow}>
            <Lock size={13} color={palette.textMuted} />
            <Text style={[styles.devNote, { color: palette.textMuted }]}>
              RevenueCat billing connects when you add your Play Store / App Store API keys.
            </Text>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingTop: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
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
    gap: Spacing.lg,
  },
  hero: {
    alignItems: 'center',
    gap: 10,
    paddingTop: Spacing.sm,
  },
  iconWrap: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  benefitRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  benefitTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  benefitDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  privacyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  privacyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  planGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  planCard: {
    flex: 1,
    gap: 6,
    padding: Spacing.md,
  },
  planPrice: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 4,
  },
  planSub: {
    fontSize: 12,
  },
  devNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  devNote: {
    fontSize: 12,
    textAlign: 'center',
    flex: 1,
  },
});
