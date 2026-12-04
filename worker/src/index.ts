/**
 * Stillness Zero-Log AI Coach Proxy (Cloudflare Worker)
 *
 * Strictly stateless:
 * - Never persists prompts, replies, or IP addresses.
 * - Never receives app usage logs or device identifiers.
 * - Calls Gemini API with your GEMINI_API_KEY secret.
 */

export interface Env {
  GEMINI_API_KEY: string;
}

interface SuggestBody {
  mood?: string;
  availableMinutes?: number;
  interests?: string[];
}

interface ChatBody {
  message?: string;
  interests?: string[];
  history?: { role: 'user' | 'assistant'; content: string }[];
}

const SYSTEM_PROMPT = `You are Stillness Coach — a warm, calm, non-judgmental digital wellbeing companion.
Help the user step away from doomscrolling or gaming loops with practical, cozy offline leisure ideas and gentle time-management advice.
Keep responses concise (under 140 words), warm, grounded, and actionable. Never guilt-trip or lecture.`;

async function callGemini(apiKey: string, userPrompt: string): Promise<string> {
  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

  const res = await fetch(`${url}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 280,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini upstream error: ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    throw new Error('Empty Gemini response');
  }
  return text;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return jsonResponse({}, 204);
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname.endsWith('/health')) {
      return jsonResponse({
        ok: true,
        configured: Boolean(env.GEMINI_API_KEY),
        mode: 'zero-log',
      });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }
    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: 'GEMINI_API_KEY secret not configured' }, 503);
    }

    try {
      if (url.pathname.endsWith('/suggest')) {
        const body = (await request.json()) as SuggestBody;
        const mood = String(body.mood ?? 'bored').slice(0, 30);
        const mins = Math.max(5, Math.min(180, Number(body.availableMinutes ?? 15)));
        const interests = Array.isArray(body.interests)
          ? body.interests.slice(0, 8).join(', ')
          : 'reading, walking, tea';

        const prompt = `The user currently feels ${mood} and has ${mins} free minutes instead of scrolling. Their hobbies/interests include: ${interests}.
Give 1 brief validating sentence and 3 cozy, specific offline leisure swaps tailored to this mood and time window as bullet points.`;

        const reply = await callGemini(env.GEMINI_API_KEY, prompt);
        return jsonResponse({ reply });
      }

      if (url.pathname.endsWith('/chat')) {
        const body = (await request.json()) as ChatBody;
        const message = String(body.message ?? '').trim().slice(0, 800);
        if (!message) return jsonResponse({ error: 'Message is required' }, 400);

        const interests = Array.isArray(body.interests)
          ? body.interests.slice(0, 8).join(', ')
          : '';
        const historyBlock = Array.isArray(body.history)
          ? body.history
              .slice(-4)
              .map((h) => `${h.role === 'user' ? 'User' : 'Coach'}: ${String(h.content).slice(0, 300)}`)
              .join('\n')
          : '';

        const prompt = [
          interests ? `User offline interests: ${interests}` : '',
          historyBlock ? `Recent context:\n${historyBlock}` : '',
          `User message: ${message}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        const reply = await callGemini(env.GEMINI_API_KEY, prompt);
        return jsonResponse({ reply });
      }

      return jsonResponse({ error: 'Not found' }, 404);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Unexpected error' },
        502
      );
    }
  },
};
