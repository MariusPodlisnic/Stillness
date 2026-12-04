import { MoodOption, SwapActivity } from '@/types/stillness';

export interface CoachSuggestionRequest {
  mood: MoodOption;
  availableMinutes: number;
  interests: string[];
  workerUrl: string;
  localSwaps: SwapActivity[];
}

export interface CoachReply {
  content: string;
  source: 'ai' | 'offline';
}

export interface CoachChatRequest {
  userMessage: string;
  interests: string[];
  workerUrl: string;
  recentHistory: { role: 'user' | 'assistant'; content: string }[];
}

const MOOD_ADVICE: Record<MoodOption, string> = {
  tired: 'Your brain is asking for real rest, not faster stimulation. Low-effort offline breaks restore energy far better than feeds.',
  restless: 'That itchy urge to tap usually means pent-up energy. A tiny physical reset breaks the loop in under two minutes.',
  stressed: 'Doomscrolling numbs stress for 30 seconds and amplifies it after. Give your nervous system a quiet exhale first.',
  bored: 'Boredom is actually the doorway to curiosity. Pick one small tactile thing for the next few minutes.',
  curious: 'Channel that curiosity into something you chose on purpose instead of what an algorithm put next.',
};

function pickOfflineActivities(
  mood: MoodOption,
  availableMinutes: number,
  interests: string[],
  localSwaps: SwapActivity[]
): string[] {
  const scored = localSwaps.map((item) => {
    let score = 0;
    if (item.moods.includes(mood)) score += 3;
    if (item.durationMinutes <= availableMinutes) score += 2;
    else if (item.durationMinutes <= availableMinutes + 10) score += 1;

    const lower = item.title.toLowerCase();
    for (const interest of interests) {
      if (interest.trim() && lower.includes(interest.trim().toLowerCase())) {
        score += 3;
      }
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 3).map((s) => `• ${s.item.title} (${s.item.durationMinutes} min)`);

  if (interests.length > 0 && availableMinutes >= 15) {
    const primaryInterest = interests[0];
    top[2] = `• Spend ${Math.min(availableMinutes, 25)} min on ${primaryInterest} with your phone in another room`;
  }
  return top;
}

function buildOfflineChatReply(userMessage: string, interests: string[]): string {
  const lower = userMessage.toLowerCase();
  const interestHint = interests.length > 0 ? interests.slice(0, 2).join(' or ') : 'a short walk or reading';

  if (lower.includes('sleep') || lower.includes('night') || lower.includes('bed')) {
    return (
      'Late-night scrolling is one of the trickiest loops because willpower is lowest when you are tired.\n\n' +
      'Try this gentle 2-step reset tonight:\n' +
      '1. Plug your phone in across the room 30 minutes before bed.\n' +
      '2. Turn on your Evening Wind-Down schedule in Stillness so apps quietly pause before you even open them.\n\n' +
      `Swap the last 15 minutes with ${interestHint} or jotting tomorrow's top 2 priorities on paper.`
    );
  }

  if (lower.includes('game') || lower.includes('gaming')) {
    return (
      'Games are designed around "just one more round" loops. The trick is making stopping automatic instead of a debate:\n\n' +
      '1. Give Games its own category with Medium or Hard mode so you get a clean boundary when your daily budget finishes.\n' +
      '2. Decide your stop cue *before* launching (e.g., "2 matches or 30 minutes").\n' +
      `3. Line up an easy landing activity right after—like grabbing water or spending 10 minutes on ${interestHint}.`
    );
  }

  if (lower.includes('focus') || lower.includes('study') || lower.includes('work') || lower.includes('procrastin')) {
    return (
      'When focus feels heavy, start ridiculously small:\n\n' +
      '• Set a 15-minute focus sprint and leave your phone face-down out of arm’s reach.\n' +
      '• Write down just the *first tiny step* (e.g., open the document, write 3 bullet points).\n' +
      '• When the 15 minutes finish, take a real 3-minute stretch break instead of checking feeds.'
    );
  }

  return (
    'Here is a calm reset you can try right now:\n\n' +
    '1. Take one slow breath and drop your shoulders.\n' +
    '2. Ask: "Am I looking for rest, distraction, or connection?"\n' +
    `3. Give yourself 10 phone-free minutes with ${interestHint}, or step away for a glass of water.\n\n` +
    'Privacy note: Stillness Coach never sees your app usage logs—only what you choose to type here.'
  );
}

export interface CoachHealthResult {
  ok: boolean;
  configured: boolean;
  message: string;
}

/**
 * Zero-log AI Coach: NEVER receives app names or usage logs.
 * Sends only the user's explicit mood, free minutes, interests, or chat prompt
 * to the stateless Cloudflare Worker proxy; falls back gracefully offline.
 */
export const AICoachService = {
  async testConnection(workerUrl: string): Promise<CoachHealthResult> {
    const trimmed = workerUrl.trim();
    if (!trimmed) {
      return {
        ok: true,
        configured: false,
        message: 'Using built-in 100% offline smart coach (no cloud URL set).',
      };
    }
    try {
      const res = await fetch(`${trimmed.replace(/\/$/, '')}/health`, {
        method: 'GET',
      });
      if (!res.ok) {
        return {
          ok: false,
          configured: false,
          message: `Proxy responded with HTTP ${res.status}.`,
        };
      }
      const data = (await res.json()) as { ok?: boolean; configured?: boolean };
      if (data.ok && data.configured) {
        return {
          ok: true,
          configured: true,
          message: 'Connected to Gemini Zero-Log Worker!',
        };
      }
      return {
        ok: false,
        configured: false,
        message: 'Worker is reachable, but GEMINI_API_KEY secret is not configured yet.',
      };
    } catch {
      return {
        ok: false,
        configured: false,
        message: 'Could not reach proxy URL — Stillness will use the offline coach automatically.',
      };
    }
  },

  async suggestOfflineSwap(req: CoachSuggestionRequest): Promise<CoachReply> {
    const trimmedUrl = req.workerUrl.trim();
    if (trimmedUrl) {
      try {
        const res = await fetch(`${trimmedUrl.replace(/\/$/, '')}/suggest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mood: req.mood,
            availableMinutes: req.availableMinutes,
            interests: req.interests.slice(0, 8),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { reply?: string };
          if (data.reply) {
            return { content: data.reply, source: 'ai' };
          }
        }
      } catch {
        // Offline or worker unreachable -> fall back cleanly
      }
    }

    const intro = MOOD_ADVICE[req.mood];
    const ideas = pickOfflineActivities(
      req.mood,
      req.availableMinutes,
      req.interests,
      req.localSwaps
    );
    return {
      content: `${intro}\n\nHere are 3 cozy swaps for the next ${req.availableMinutes} minutes:\n${ideas.join('\n')}`,
      source: 'offline',
    };
  },

  async sendChatMessage(req: CoachChatRequest): Promise<CoachReply> {
    const trimmedUrl = req.workerUrl.trim();
    if (trimmedUrl) {
      try {
        const res = await fetch(`${trimmedUrl.replace(/\/$/, '')}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: req.userMessage,
            interests: req.interests.slice(0, 8),
            history: req.recentHistory.slice(-6),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { reply?: string };
          if (data.reply) {
            return { content: data.reply, source: 'ai' };
          }
        }
      } catch {
        // Fall back to local coach
      }
    }

    return {
      content: buildOfflineChatReply(req.userMessage, req.interests),
      source: 'offline',
    };
  },
};
