import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Lock, Send, Sparkles, Trash2 } from 'lucide-react-native';

import {
  CozyButton,
  CozyCard,
  CozyScreen,
  SectionHeader,
} from '@/components/cozy/CozyPrimitives';
import { useStillness } from '@/context/StillnessContext';
import { AICoachService } from '@/services/aiCoach';
import { useCozyTheme } from '@/theme/ThemeProvider';
import { Radii, Spacing } from '@/theme/tokens';
import { MoodOption } from '@/types/stillness';

const MOODS: { id: MoodOption; label: string }[] = [
  { id: 'bored', label: 'Bored' },
  { id: 'tired', label: 'Tired' },
  { id: 'stressed', label: 'Stressed' },
  { id: 'restless', label: 'Restless' },
];

const DURATIONS = [5, 15, 30, 60];

const QUICK_PROMPTS = [
  'Help me stop scrolling before bed',
  'How do I stop playing one more game?',
  'Give me a calm 20-minute break idea',
];

export default function CoachScreen() {
  const { palette } = useCozyTheme();
  const {
    isPro,
    preferences,
    swaps,
    coachMessages,
    addCoachMessage,
    clearCoachHistory,
    openPaywall,
  } = useStillness();

  const [mood, setMood] = useState<MoodOption>('bored');
  const [minutes, setMinutes] = useState(15);
  const [swapText, setSwapText] = useState<string | null>(null);
  const [loadingSwap, setLoadingSwap] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);

  const handleSuggest = async () => {
    setLoadingSwap(true);
    try {
      const reply = await AICoachService.suggestOfflineSwap({
        mood,
        availableMinutes: minutes,
        interests: preferences.coachInterests,
        workerUrl: isPro ? preferences.coachWorkerUrl : '',
        localSwaps: swaps,
      });
      setSwapText(reply.content);
    } finally {
      setLoadingSwap(false);
    }
  };

  const handleSend = async (override?: string) => {
    if (!isPro) {
      openPaywall('Unlock private AI coaching with Stillness Pro.');
      return;
    }
    const text = (override ?? chatInput).trim();
    if (!text || sending) return;

    setChatInput('');
    setSending(true);
    try {
      await addCoachMessage({
        id: `u-${Date.now()}`,
        role: 'user',
        content: text,
        createdAt: Date.now(),
        source: 'ai',
      });
      const reply = await AICoachService.sendChatMessage({
        userMessage: text,
        interests: preferences.coachInterests,
        workerUrl: preferences.coachWorkerUrl,
        recentHistory: coachMessages.map((m) => ({ role: m.role, content: m.content })),
      });
      await addCoachMessage({
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        content: reply.content,
        createdAt: Date.now() + 1,
        source: reply.source,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <CozyScreen scroll={false} contentStyle={{ paddingHorizontal: 0 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <Text style={[styles.title, { color: palette.text }]}>AI Coach</Text>
            <Text style={[styles.sub, { color: palette.textMuted }]}>
              Offline leisure ideas & time advice · never sees your apps
            </Text>
          </View>

          {/* Simple Offline Swapper */}
          <CozyCard elevated style={{ gap: 14 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                What to do instead of scrolling?
              </Text>
              <Sparkles size={17} color={palette.accent} />
            </View>

            <View style={styles.chips}>
              {MOODS.map((m) => {
                const active = mood === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setMood(m.id)}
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
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.chips}>
              {DURATIONS.map((mins) => {
                const active = minutes === mins;
                return (
                  <Pressable
                    key={mins}
                    onPress={() => setMinutes(mins)}
                    style={[
                      styles.chip,
                      { backgroundColor: active ? palette.accent : palette.surfaceSubtle },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? '#FCF9F4' : palette.text,
                        fontSize: 13,
                        fontWeight: '600',
                      }}
                    >
                      {mins}m
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <CozyButton
              label={loadingSwap ? 'Finding ideas...' : 'Suggest Ideas'}
              disabled={loadingSwap}
              onPress={() => void handleSuggest()}
            />

            {swapText ? (
              <View style={[styles.result, { backgroundColor: palette.surfaceSubtle }]}>
                <Text style={[styles.resultText, { color: palette.text }]}>{swapText}</Text>
              </View>
            ) : null}
          </CozyCard>

          {/* Simple Chat */}
          <SectionHeader
            title="Ask Coach"
            action={
              coachMessages.length > 0 ? (
                <Pressable onPress={() => void clearCoachHistory()}>
                  <Trash2 size={16} color={palette.textMuted} />
                </Pressable>
              ) : null
            }
          />

          {!isPro ? (
            <CozyCard style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Lock size={16} color={palette.accent} />
                <Text style={[styles.cardTitle, { color: palette.text }]}>Stillness Pro</Text>
              </View>
              <Text style={[styles.bodyText, { color: palette.textSecondary }]}>
                Unlock private time-management coaching and habit advice.
              </Text>
              <CozyButton
                label="Unlock AI Coach"
                variant="accent"
                onPress={() => openPaywall('Unlock the private AI Coach chat with Stillness Pro.')}
              />
            </CozyCard>
          ) : (
            <CozyCard style={{ gap: 12 }}>
              {coachMessages.length === 0 ? (
                <View style={{ gap: 8 }}>
                  {QUICK_PROMPTS.map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => void handleSend(p)}
                      style={[
                        styles.starter,
                        { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                      ]}
                    >
                      <Text style={{ color: palette.text, fontSize: 13 }}>{p}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {coachMessages.map((msg) => (
                    <View
                      key={msg.id}
                      style={[
                        styles.bubble,
                        msg.role === 'user'
                          ? { alignSelf: 'flex-end', backgroundColor: palette.primary }
                          : { alignSelf: 'flex-start', backgroundColor: palette.surfaceSubtle },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 14,
                          lineHeight: 21,
                          color: msg.role === 'user' ? palette.primaryText : palette.text,
                        }}
                      >
                        {msg.content}
                      </Text>
                    </View>
                  ))}
                  {sending ? (
                    <ActivityIndicator color={palette.primary} style={{ alignSelf: 'flex-start' }} />
                  ) : null}
                </View>
              )}

              <View style={styles.inputRow}>
                <TextInput
                  placeholder="Ask how to spend your time better..."
                  placeholderTextColor={palette.textMuted}
                  value={chatInput}
                  onChangeText={setChatInput}
                  onSubmitEditing={() => void handleSend()}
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
                  disabled={sending}
                  onPress={() => void handleSend()}
                  style={[styles.sendBtn, { backgroundColor: palette.primary }]}
                >
                  <Send size={16} color={palette.primaryText} />
                </Pressable>
              </View>
            </CozyCard>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </CozyScreen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 110,
    gap: Spacing.md,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  sub: {
    fontSize: 13,
    marginTop: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  result: {
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  resultText: {
    fontSize: 14,
    lineHeight: 22,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  starter: {
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  bubble: {
    maxWidth: '88%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.md,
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
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
