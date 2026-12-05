import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckCircle2,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react-native';

import {
  CozyButton,
  CozyCard,
  CozyScreen,
  SectionHeader,
} from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { formatMinutesToClock } from '@/services/ruleEngine';
import { ScreenTimeBridge } from '@/services/screenTimeBridge';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { PALETTES, Radii } from '@/theme/tokens';
import { CozyThemeId, QuoteTone } from '@/types/stillness';

const THEMES: { id: CozyThemeId; label: string; swatch: string; isPro: boolean }[] = [
  { id: 'system', label: 'Auto', swatch: '#8B8177', isPro: false },
  { id: 'linen', label: 'Linen', swatch: PALETTES.linen.background, isPro: false },
  { id: 'hearth', label: 'Charcoal', swatch: PALETTES.hearth.background, isPro: false },
  { id: 'sage', label: 'Sage', swatch: PALETTES.sage.background, isPro: true },
  { id: 'dusk', label: 'Dusk', swatch: PALETTES.dusk.background, isPro: true },
];

const QUOTE_TONES: { id: QuoteTone; label: string }[] = [
  { id: 'warm', label: 'Warm' },
  { id: 'stoic', label: 'Stoic' },
  { id: 'playful', label: 'Playful' },
  { id: 'custom', label: 'My Notes' },
];

export default function SettingsScreen() {
  const { palette } = useCozyTheme();
  const {
    isPro,
    preferences,
    permissions,
    schedules,
    quotes,
    updatePreferences,
    saveSchedule,
    saveQuote,
    removeQuote,
    refreshSystemState,
    openPaywall,
    resetAllLocalData,
  } = useStillness();

  const [quoteDraft, setQuoteDraft] = useState('');
  const [workerDraft, setWorkerDraft] = useState(preferences.coachWorkerUrl);

  const customQuotes = quotes.filter((q) => q.isCustom);
  const windDown = schedules[0];

  const handleAddQuote = async () => {
    const trimmed = quoteDraft.trim();
    if (!trimmed) return;
    if (!isPro && customQuotes.length >= 2) {
      openPaywall('Save unlimited personal quotes with Stillness Pro.');
      return;
    }
    await saveQuote({
      id: `q-custom-${Date.now()}`,
      text: trimmed,
      author: 'You',
      tone: 'custom',
      isCustom: true,
    });
    setQuoteDraft('');
  };

  const confirmReset = () => {
    Alert.alert('Reset Stillness?', 'This erases your local app rules and custom quotes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => void resetAllLocalData() },
    ]);
  };

  return (
    <CozyScreen>
      <Text style={[styles.title, { color: palette.text }]}>Settings</Text>

      {/* Permissions (Compact) */}
      <SectionHeader title="Android Permissions" />
      <CozyCard style={{ gap: 12 }}>
        <PermRow
          label="Usage Access"
          granted={permissions.usageAccess}
          onGrant={async () => {
            await ScreenTimeBridge.openUsageAccessSettings();
            await refreshSystemState();
          }}
        />
        <PermRow
          label="Display Over Apps"
          granted={permissions.overlayPermission}
          onGrant={async () => {
            await ScreenTimeBridge.openOverlaySettings();
            await refreshSystemState();
          }}
        />
        <PermRow
          label="Notifications"
          granted={permissions.notifications}
          onGrant={async () => {
            await ScreenTimeBridge.requestNotificationPermission();
            await refreshSystemState();
          }}
        />
        <PermRow
          label="Battery Unrestricted"
          granted={Boolean(permissions.batteryUnrestricted)}
          onGrant={async () => {
            await ScreenTimeBridge.openBatteryOptimizationSettings();
            await refreshSystemState();
          }}
        />
        <CozyButton
          label="Open App Info (Pop-ups & Autostart)"
          variant="secondary"
          compact
          onPress={() => void ScreenTimeBridge.openAppDetailsSettings()}
        />
      </CozyCard>

      {/* Motivational Quotes */}
      <SectionHeader title="Quotes" />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.chipRow}>
          {QUOTE_TONES.map((t) => {
            const active = preferences.quoteTone === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => void updatePreferences({ quoteTone: t.id })}
                style={[
                  styles.chip,
                  { backgroundColor: active ? palette.primary : palette.surfaceSubtle },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primaryText : palette.text,
                    fontSize: 13,
                    fontWeight: '600',
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.inputRow}>
          <TextInput
            placeholder="Add your own reminder quote..."
            placeholderTextColor={palette.textMuted}
            value={quoteDraft}
            onChangeText={setQuoteDraft}
            style={[
              styles.input,
              {
                backgroundColor: palette.surfaceSubtle,
                color: palette.text,
                borderColor: palette.border,
              },
            ]}
          />
          <Pressable
            onPress={() => void handleAddQuote()}
            style={[styles.addBtn, { backgroundColor: palette.primary }]}
          >
            <Plus size={18} color={palette.primaryText} />
          </Pressable>
        </View>

        {customQuotes.map((q) => (
          <View key={q.id} style={styles.rowBetween}>
            <Text style={[styles.quoteItem, { color: palette.textSecondary }]}>“{q.text}”</Text>
            <Pressable onPress={() => void removeQuote(q.id)}>
              <Trash2 size={15} color={palette.textMuted} />
            </Pressable>
          </View>
        ))}
      </CozyCard>

      {/* Evening Wind-Down */}
      {windDown ? (
        <>
          <SectionHeader title="Night Wind-Down" />
          <CozyCard style={styles.rowBetween}>
            <View>
              <Text style={[styles.rowLabel, { color: palette.text }]}>{windDown.name}</Text>
              <Text style={[styles.subText, { color: palette.textMuted }]}>
                {formatMinutesToClock(windDown.startMinute)} –{' '}
                {formatMinutesToClock(windDown.endMinute)}
              </Text>
            </View>
            <Switch
              value={windDown.enabled}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.surfaceElevated}
              onValueChange={(v) => void saveSchedule({ ...windDown, enabled: v })}
            />
          </CozyCard>
        </>
      ) : null}

      {/* Theme */}
      <SectionHeader title="Theme" />
      <CozyCard>
        <View style={styles.chipRow}>
          {THEMES.map((t) => {
            const active = preferences.themeId === t.id;
            const locked = t.isPro && !isPro;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  if (locked) {
                    openPaywall('Unlock Sage & Dusk themes with Stillness Pro.');
                    return;
                  }
                  void updatePreferences({ themeId: t.id });
                }}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? palette.primarySoft : palette.surfaceSubtle,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <View style={[styles.swatch, { backgroundColor: t.swatch }]} />
                <Text style={{ color: palette.text, fontSize: 13, fontWeight: '600' }}>
                  {t.label}
                </Text>
                {locked ? <Lock size={11} color={palette.accent} /> : null}
              </Pressable>
            );
          })}
        </View>
      </CozyCard>

      {/* Stillness Pro + AI Proxy */}
      <SectionHeader title="Stillness Pro" />
      <CozyCard style={{ gap: 12 }}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} color={palette.accent} />
            <Text style={[styles.rowLabel, { color: palette.text }]}>
              {isPro ? 'Pro Preview Active' : 'Free Plan'}
            </Text>
          </View>
          <Switch
            value={preferences.devProOverride}
            trackColor={{ false: palette.border, true: palette.primary }}
            thumbColor={palette.surfaceElevated}
            onValueChange={(v) => void updatePreferences({ devProOverride: v })}
          />
        </View>

        <View style={styles.inputRow}>
          <TextInput
            placeholder="Optional AI Coach Worker URL"
            placeholderTextColor={palette.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            value={workerDraft}
            onChangeText={setWorkerDraft}
            style={[
              styles.input,
              {
                backgroundColor: palette.surfaceSubtle,
                color: palette.text,
                borderColor: palette.border,
              },
            ]}
          />
          <CozyButton
            label="Save"
            variant="secondary"
            compact
            onPress={() => void updatePreferences({ coachWorkerUrl: workerDraft.trim() })}
          />
        </View>
      </CozyCard>

      {/* Privacy & Reset */}
      <CozyCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={16} color={palette.primary} />
          <Text style={[styles.rowLabel, { color: palette.text }]}>100% On-Device Privacy</Text>
        </View>
        <Text style={[styles.subText, { color: palette.textMuted }]}>
          Zero accounts, zero analytics, zero cloud usage logs.
        </Text>
        <CozyButton label="Reset Local Data" variant="danger" compact onPress={confirmReset} />
      </CozyCard>
    </CozyScreen>
  );
}

function PermRow({
  label,
  granted,
  onGrant,
}: {
  label: string;
  granted: boolean;
  onGrant: () => void;
}) {
  const { palette } = useCozyTheme();
  return (
    <View style={styles.rowBetween}>
      <Text style={[styles.rowLabel, { color: palette.text }]}>{label}</Text>
      {granted ? (
        <CheckCircle2 size={18} color={palette.primary} />
      ) : (
        <CozyButton label="Allow" variant="secondary" compact onPress={onGrant} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  subText: {
    fontSize: 12,
    lineHeight: 18,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteItem: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  themeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
});
