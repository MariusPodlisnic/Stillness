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
import {
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react-native';

import {
  CozyBadge,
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
  { id: 'curious', label: 'Curious' },
];

const DURATIONS = [5, 15, 30, 60];

const PROMPT_STARTERS = [
  'Help me stop scrolling right before bed',
  'How do I stop "just one more game" loops?',
  'Plan a calm 1-hour phone-free evening',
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
    updatePreferences,
    openPaywall,
  } = useStillness();

  const [selectedMood, setSelectedMood] = useState<MoodOption>('bored');
  const [selectedMinutes, setSelectedMinutes] = useState<number>(15);
  const [swapResult, setSwapResult] = useState<{ content: string; source: 'ai' | 'offline' } | null>(
    null
  );
  const [loadingSwap, setLoadingSwap] = useState(false);

  const [interestInput, setInterestInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const handleGenerateSwap = async () => {
    setLoadingSwap(true);
    try {
      const reply = await AICoachService.suggestOfflineSwap({
        mood: selectedMood,
        availableMinutes: selectedMinutes,
        interests: preferences.coachInterests,
        workerUrl: isPro ? preferences.coachWorkerUrl : '',
        localSwaps: swaps,
      });
      setSwapResult(reply);
    } finally {
      setLoadingSwap(false);
    }
  };

  const handleSendChat = async (textOverride?: string) => {
    if (!isPro) {
      openPaywall('Unlock the Zero-Log AI Discipline Coach chat with Stillness Pro.');
      return;
    }
    const text = (textOverride ?? chatInput).trim();
    if (!text || sendingChat) return;

    setChatInput('');
    setSendingChat(true);
    try {
      await addCoachMessage({
        id: `msg-u-${Date.now()}`,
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
        id: `msg-a-${Date.now() + 1}`,
        role: 'assistant',
        content: reply.content,
        createdAt: Date.now() + 1,
        source: reply.source,
      });
    } finally {
      setSendingChat(false);
    }
  };

  const handleAddInterest = async () => {
    const trimmed = interestInput.trim();
    if (!trimmed) return;
    if (preferences.coachInterests.includes(trimmed)) {
      setInterestInput('');
      return;
    }
    await updatePreferences({
      coachInterests: [...preferences.coachInterests, trimmed].slice(0, 10),
    });
    setInterestInput('');
  };

  const handleRemoveInterest = async (interest: string) => {
    await updatePreferences({
      coachInterests: preferences.coachInterests.filter((i) => i !== interest),
    });
  };

  return (
    <CozyScreen scroll={false} contentStyle={{ paddingHorizontal: 0 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.screenTitle, { color: palette.text }]}>Stillness Coach</Text>
              <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                Offline leisure ideas & calm time advice
              </Text>
            </View>
            <CozyBadge label={isPro ? 'Pro Active' : 'Offline Preview'} tone={isPro ? 'primary' : 'accent'} />
          </View>

          {/* Zero-Log Privacy Strip */}
          <View style={[styles.privacyBanner, { backgroundColor: palette.primarySoft }]}>
            <ShieldCheck size={17} color={palette.primary} />
            <Text style={[styles.privacyText, { color: palette.primary }]}>
              Zero-Log Privacy: Coach never reads your app list or usage history. It only uses the
              mood, interests, and questions you enter here.
            </Text>
          </View>

          {/* Interactive Leisure Swapper */}
          <CozyCard elevated style={{ gap: Spacing.md }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Instead of scrolling right now...
              </Text>
              <Sparkles size={18} color={palette.accent} />
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>How do you feel?</Text>
              <View style={styles.chipWrap}>
                {MOODS.map((m) => {
                  const active = selectedMood === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setSelectedMood(m.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceSubtle,
                        },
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
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                How much free time do you have?
              </Text>
              <View style={styles.chipWrap}>
                {DURATIONS.map((mins) => {
                  const active = selectedMinutes === mins;
                  return (
                    <Pressable
                      key={mins}
                      onPress={() => setSelectedMinutes(mins)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.accent : palette.surfaceSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 13,
                          fontWeight: '600',
                        }}
                      >
                        {mins} min
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <CozyButton
              label={loadingSwap ? 'Thinking of cozy ideas...' : 'Suggest Offline Swaps'}
              disabled={loadingSwap}
              onPress={() => void handleGenerateSwap()}
            />

            {swapResult ? (
              <View
                style={[
                  styles.resultBox,
                  { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.resultText, { color: palette.text }]}>
                  {swapResult.content}
                </Text>
                <Text style={[styles.sourceTag, { color: palette.textMuted }]}>
                  {swapResult.source === 'ai'
                    ? 'Powered by Gemini (stateless zero-log proxy)'
                    : 'Generated locally on-device (offline smart coach)'}
                </Text>
              </View>
            ) : null}
          </CozyCard>

          {/* Local Interests Profile */}
          <SectionHeader
            title="Your Offline Interests"
            subtitle="Stored only on this device to personalize ideas"
          />
          <CozyCard style={{ gap: 12 }}>
            <View style={styles.chipWrap}>
              {preferences.coachInterests.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => void handleRemoveInterest(item)}
                  style={[styles.interestPill, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Text style={[styles.interestText, { color: palette.text }]}>{item}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>×</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.addInterestRow}>
              <TextInput
                placeholder="Add hobby (e.g., sketching, guitar, tea)"
                placeholderTextColor={palette.textMuted}
                value={interestInput}
                onChangeText={setInterestInput}
                onSubmitEditing={() => void handleAddInterest()}
                style={[
                  styles.inlineInput,
                  {
                    backgroundColor: palette.surfaceSubtle,
                    color: palette.text,
                    borderColor: palette.border,
                  },
                ]}
              />
              <Pressable
                onPress={() => void handleAddInterest()}
                style={[styles.squareBtn, { backgroundColor: palette.primary }]}
              >
                <Plus size={18} color={palette.primaryText} />
              </Pressable>
            </View>
          </CozyCard>

          {/* Private Coaching Chat */}
          <SectionHeader
            title="Ask Your Time Coach"
            subtitle="Habit strategies & gentle accountability"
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
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Lock size={17} color={palette.accent} />
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Stillness Pro Feature
                  </Text>
                </View>
                <CozyBadge label="Pro" tone="accent" />
              </View>
              <Text style={[styles.helperText, { color: palette.textSecondary }]}>
                Get personalized, private coaching on building calmer evenings, breaking gaming
                binges, and designing realistic routines.
              </Text>
              <CozyButton
                label="Unlock AI Coach (or Enable Pro Preview)"
                variant="accent"
                onPress={() =>
                  openPaywall('Unlock private AI time-management coaching with Stillness Pro.')
                }
              />
            </CozyCard>
          ) : (
            <CozyCard style={{ gap: 12 }}>
              {coachMessages.length === 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.labelSmall, { color: palette.textMuted }]}>
                    Try asking:
                  </Text>
                  {PROMPT_STARTERS.map((starter) => (
                    <Pressable
                      key={starter}
                      onPress={() => void handleSendChat(starter)}
                      style={[
                        styles.starterBtn,
                        { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                      ]}
                    >
                      <Text style={{ color: palette.text, fontSize: 13 }}>{starter}</Text>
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
                          ? {
                              alignSelf: 'flex-end',
                              backgroundColor: palette.primary,
                            }
                          : {
                              alignSelf: 'flex-start',
                              backgroundColor: palette.surfaceSubtle,
                            },
                      ]}
                    >
                      <Text
                        style={[
                          styles.bubbleText,
                          { color: msg.role === 'user' ? palette.primaryText : palette.text },
                        ]}
                      >
                        {msg.content}
                      </Text>
                    </View>
                  ))}
                  {sendingChat ? (
                    <ActivityIndicator
                      color={palette.primary}
                      style={{ alignSelf: 'flex-start', marginLeft: 8 }}
                    />
                  ) : null}
                </View>
              )}

              <View style={styles.addInterestRow}>
                <TextInput
                  placeholder="Ask how to reclaim your evening..."
                  placeholderTextColor={palette.textMuted}
                  value={chatInput}
                  onChangeText={setChatInput}
                  onSubmitEditing={() => void handleSendChat()}
                  style={[
                    styles.inlineInput,
                    {
                      backgroundColor: palette.surfaceSubtle,
                      color: palette.text,
                      borderColor: palette.border,
                    },
                  ]}
                />
                <Pressable
                  disabled={sendingChat}
                  onPress={() => void handleSendChat()}
                  style={[styles.squareBtn, { backgroundColor: palette.primary }]}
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
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: 120,
    gap: Spacing.md,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Spacing.md,
    borderRadius: Radii.md,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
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
  labelSmall: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  resultBox: {
    padding: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 8,
  },
  resultText: {
    fontSize: 14,
    lineHeight: 22,
  },
  sourceTag: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  interestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  interestText: {
    fontSize: 13,
    fontWeight: '600',
  },
  addInterestRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  inlineInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  squareBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperText: {
    fontSize: 14,
    lineHeight: 20,
  },
  starterBtn: {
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
  bubbleText: {
    fontSize: 14,
    lineHeight: 21,
  },
});
