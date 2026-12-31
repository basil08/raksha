import { Memory } from './memory.ts';
import { loadPreferences } from './preferences.ts';
import { chat, type ChatFn } from './model.ts';
import type { PreferenceRule } from './types.ts';

/**
 * Consolidation — the agent's "sleep".
 *
 * Periodically (and on demand) the daemon reads the event log since the last
 * run and asks the model to distill durable standing preferences and
 * clarifying questions. Nothing is applied automatically: everything lands in
 * a human review queue (the active-learning loop — the agent asks, the
 * principal disposes). Accepting a candidate writes it to preferences.yaml
 * with provenance; answering a question does the same with source
 * 'user_answer'.
 */

function tokens(s: string): Set<string> {
  return new Set(
    s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2),
  );
}

/** Jaccard token overlap >= 0.6 against any existing rule → duplicate. */
export function isDuplicate(candidate: string, existing: string[]): boolean {
  const a = tokens(candidate);
  if (!a.size) return false;
  return existing.some((e) => {
    const b = tokens(e);
    if (!b.size) return false;
    const inter = [...a].filter((w) => b.has(w)).length;
    const union = new Set([...a, ...b]).size;
    return inter / union >= 0.6;
  });
}

const NEGATIVE = /\b(?:never|don'?t|do not|no longer|stop|avoid|not)\b/i;

/** An existing rule about the same thing that says the opposite. */
export function findOpposite(text: string, rules: PreferenceRule[]): PreferenceRule | undefined {
  const topic = (s: string) => s.replace(/\b(?:always|never|don'?t|do not|no longer|stop|avoid|not|please)\b/gi, ' ');
  return rules.find((r) => NEGATIVE.test(r.text) !== NEGATIVE.test(text) && isDuplicate(topic(text), [topic(r.text)]));
}

/** Extract the first JSON object from model output (fences, prose around it). */
export function parseJsonLoose(text: string): any {
  const cleaned = text.replace(/```(?:json)?/g, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

const SYSTEM = `You are the nightly consolidation process ("sleep") of a personal guardian agent.
Your job: read the event log since the last consolidation and distill durable standing
preferences about the user — how they want things done, what to stop doing, what matters.
Rules:
- Only extract preferences clearly supported by the events. Never invent.
- Prefer behavioral rules ("Never do X", "Always do Y", "Prefer Z") over facts.
- Output ONLY JSON. No markdown, no commentary.`;

export interface ConsolidationResult {
  scanned: number;
  candidates: number;
  questions: number;
}

export async function runConsolidation(
  memory: Memory,
  chatFn: ChatFn = chat,
): Promise<ConsolidationResult> {
  // Track progress by event id, and only on success, so a model outage or a chat
  // that arrives mid-run is picked up next time.
  const since = memory.learnedThroughId();
  const rows = memory.afterId(since);
  const throughId = rows.at(-1)?.id ?? since;
  const events = rows.filter((e) => ['chat', 'correction', 'suggestion'].includes(e.kind));

  if (!events.length) {
    memory.log('consolidation_tick', { scanned: 0, candidates: 0, questions: 0, through_id: throughId });
    return { scanned: 0, candidates: 0, questions: 0 };
  }

  const prefs = loadPreferences();
  const existing = prefs.rules.map((r) => r.text);
  const transcript = events
    .map((e) => {
      if (e.kind === 'chat')
        return `CHAT user: ${e.payload.message} | agent: ${String(e.payload.reply).slice(0, 300)}${e.payload.feedback ? ` | user feedback: ${e.payload.feedback}` : ''}`;
      if (e.kind === 'correction') return `CORRECTION: ${e.payload.rule}`;
      return `SUGGESTION file=${e.payload.file} proposal=${String(e.payload.proposal).slice(0, 200)} status=${e.payload.status}`;
    })
    .join('\n');

  const user =
    `EXISTING PREFERENCES (do not repeat these):\n${existing.map((t) => '- ' + t).join('\n') || '(none)'}\n\n` +
    `EVENTS SINCE LAST CONSOLIDATION:\n${transcript}\n\n` +
    `Respond with JSON only:\n` +
    `{"candidates": [{"text": "standing preference", "confidence": 0.0-1.0, "evidence": "what in the events supports this"}], ` +
    `"questions": [{"text": "clarifying question for the user — only where events conflict or are ambiguous"}]}\n` +
    `At most 5 candidates and 3 questions. Empty arrays are fine.`;

  let parsed: any = null;
  try {
    const { text } = await chatFn(SYSTEM, user);
    parsed = parseJsonLoose(text);
  } catch (e) {
    memory.log('consolidation_tick', { scanned: events.length, error: String(e) });
    return { scanned: events.length, candidates: 0, questions: 0 };
  }
  if (!parsed) {
    memory.log('consolidation_tick', { scanned: events.length, error: 'unparseable model output' });
    return { scanned: events.length, candidates: 0, questions: 0 };
  }

  let candidates = 0;
  let questions = 0;
  // What was already offered: don't re-ask what is waiting or was turned down.
  const offered = memory.recent('candidate', 1000).filter((c) => c.payload.status !== 'accepted').map((c) => String(c.payload.text));
  const sameSide = (text: string, others: string[]) =>
    isDuplicate(text, others.filter((o) => NEGATIVE.test(o) === NEGATIVE.test(text)));
  for (const c of (Array.isArray(parsed.candidates) ? parsed.candidates : []).slice(0, 5)) {
    const text = String(c?.text ?? '').trim();
    if (!text || sameSide(text, offered)) continue;
    // "Always X" is not a duplicate of "Never X": show it, and name the rule it goes against.
    const opposite = findOpposite(text, prefs.rules);
    if (!opposite && isDuplicate(text, existing)) continue;
    offered.push(text);
    const id = memory.countKind('candidate') + 1;
    memory.log('candidate', {
      candidate_id: id,
      type: 'preference',
      text,
      confidence: Math.max(0, Math.min(1, Number(c.confidence) || 0.5)),
      evidence: [String(c.evidence ?? ''), opposite && `Goes against your rule "${opposite.text}"`].filter(Boolean).join('. '),
      status: 'pending',
    });
    candidates++;
  }
  for (const q of (Array.isArray(parsed.questions) ? parsed.questions : []).slice(0, 3)) {
    const text = String(q?.text ?? '').trim();
    if (!text || isDuplicate(text, offered)) continue;
    offered.push(text);
    const id = memory.countKind('candidate') + 1;
    memory.log('candidate', { candidate_id: id, type: 'question', text, status: 'pending' });
    questions++;
  }
  memory.log('consolidation_tick', { scanned: events.length, candidates, questions, through_id: throughId });
  return { scanned: events.length, candidates, questions };
}
