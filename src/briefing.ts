import { Memory } from './memory.ts';
import { loadPreferences } from './preferences.ts';
import { chat, type ChatFn } from './model.ts';

/**
 * The morning briefing — proactive value, written by the model from the
 * agent's own memory and metrics. Generated on demand (CLI / UI) and
 * automatically at daemon start if the last one is older than 12h.
 */

export async function generateBriefing(memory: Memory, chatFn: ChatFn = chat): Promise<string> {
  const m = memory.metrics();
  const prefs = loadPreferences();
  const pending = memory.pendingSuggestions();
  const review = memory.pendingCandidates().length;
  const recent = memory.recent('chat', 3);

  const system = `You write the morning briefing for a personal guardian agent — the user's angel.
Warm, concrete, calm. Never generic. Max 110 words. No bullet lists, no emoji, no headers.
Mention only what is true from the data given. If nothing is notable, say so briefly and
wish them a good day. Address the user as Basil.`;

  const user = `Data for today's briefing:
- Standing preferences learned: ${prefs.rules.length}
- Conversations: ${m.chats}; corrections given: ${m.corrections}
- Suggestion acceptance: ${m.acceptance_rate === null ? 'no feedback yet' : Math.round(m.acceptance_rate * 100) + '%'}
- Proactive saves (approved suggestions): ${m.proactive_saves}
- Pending suggestions awaiting decision: ${pending.length}${pending.length ? ` (latest file: ${pending[pending.length - 1].payload.file})` : ''}
- Items awaiting the user's review: ${review}
- Recent conversations: ${recent.map((r) => `"${r.payload.message}"`).join('; ') || 'none'}

Write the briefing.`;

  const { text } = await chatFn(system, user);
  memory.log('briefing', { text });
  return text;
}

export function latestBriefing(memory: Memory): { text: string; ts: string } | null {
  const b = memory.recent('briefing', 1)[0];
  return b ? { text: b.payload.text, ts: b.ts } : null;
}

/** True if the newest briefing is older than maxAgeMs (or none exists). */
export function briefingStale(memory: Memory, maxAgeMs = 12 * 3600_000): boolean {
  const b = latestBriefing(memory);
  if (!b) return true;
  return Date.now() - new Date(b.ts).getTime() > maxAgeMs;
}
