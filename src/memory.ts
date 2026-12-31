import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface EventRow {
  id: number;
  ts: string;
  kind: string;
  payload: any;
}

function defaultDbPath(): string {
  return process.env.RAKSHA_DB ?? new URL('../data/buddy.db', import.meta.url).pathname;
}

let instance: Memory | null = null;

/** Append-only event log + uplift metrics. Everything the agent does is logged here. */
export class Memory {
  private db: DatabaseSync;

  constructor(path = defaultDbPath()) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      kind TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}'
    )`);
  }

  static shared(): Memory {
    if (!instance) instance = new Memory();
    return instance;
  }

  log(kind: string, payload: unknown, ts?: string): number {
    const r = this.db
      .prepare('INSERT INTO events (ts, kind, payload) VALUES (?, ?, ?)')
      .run(ts ?? new Date().toISOString(), kind, JSON.stringify(payload));
    return Number(r.lastInsertRowid);
  }

  get(id: number): EventRow | null {
    const row = this.db.prepare('SELECT * FROM events WHERE id = ?').get(id) as any;
    if (!row) return null;
    return { id: row.id, ts: row.ts, kind: row.kind, payload: JSON.parse(row.payload) };
  }

  setFeedback(id: number, accepted: boolean): void {
    const row = this.get(id);
    if (!row) return;
    const payload = { ...row.payload, feedback: accepted ? 'accepted' : 'dismissed' };
    this.db.prepare('UPDATE events SET payload = ? WHERE id = ?').run(JSON.stringify(payload), id);
  }

  /** Feedback targets the chat-ordinal id returned by /chat, not the raw event id. */
  setChatFeedback(chatId: number, accepted: boolean): void {
    const rows = this.db
      .prepare("SELECT * FROM events WHERE kind = 'chat' ORDER BY id")
      .all() as any[];
    const row = rows.find((r) => JSON.parse(r.payload).chat_id === chatId);
    if (!row) return;
    const payload = { ...JSON.parse(row.payload), feedback: accepted ? 'accepted' : 'dismissed' };
    this.db.prepare('UPDATE events SET payload = ? WHERE id = ?').run(JSON.stringify(payload), row.id);
  }

  countKind(kind: string): number {
    const r = this.db.prepare('SELECT COUNT(*) AS n FROM events WHERE kind = ?').get(kind) as any;
    return r.n as number;
  }

  /** All events at or after a timestamp (ISO string). */
  since(ts: string): EventRow[] {
    const rows = this.db
      .prepare('SELECT * FROM events WHERE ts >= ? ORDER BY id')
      .all(ts) as any[];
    return rows.map((r) => ({ id: r.id, ts: r.ts, kind: r.kind, payload: JSON.parse(r.payload) }));
  }

  /** Timestamp of the last consolidation run ('' if never). */
  lastConsolidationTs(): string {
    const row = this.db
      .prepare("SELECT MAX(ts) AS ts FROM events WHERE kind = 'consolidation_tick'")
      .get() as any;
    return row?.ts ?? '';
  }

  /** Oldest events after an id, so a long backlog is worked through in order. */
  afterId(id: number, limit = 200): EventRow[] {
    const rows = this.db.prepare('SELECT * FROM events WHERE id > ? ORDER BY id LIMIT ?').all(id, limit) as any[];
    return rows.map((r) => ({ id: r.id, ts: r.ts, kind: r.kind, payload: JSON.parse(r.payload) }));
  }

  /**
   * Last event the sleep job has learned from. Failed runs don't count, so
   * their events are tried again. An id, not a time: events that arrive while
   * the model is thinking must not be skipped.
   */
  learnedThroughId(): number {
    let through = 0;
    for (const r of this.all()) {
      if (r.kind === 'consolidation_tick' && !r.payload.error) through = Math.max(through, r.payload.through_id ?? r.id);
    }
    return through;
  }

  /** Pending review-queue items from consolidation (preferences + questions). */
  pendingCandidates(): EventRow[] {
    return this.all().filter((r) => r.kind === 'candidate' && r.payload.status === 'pending');
  }

  /** Human decision on a review-queue item. */
  decideCandidate(
    candidateId: number,
    decision: 'accepted' | 'rejected' | 'answered',
    answer?: string,
  ): boolean {
    const rows = this.db
      .prepare("SELECT * FROM events WHERE kind = 'candidate' ORDER BY id")
      .all() as any[];
    const row = rows.find((r) => JSON.parse(r.payload).candidate_id === candidateId);
    if (!row) return false;
    const payload = { ...JSON.parse(row.payload), status: decision };
    if (answer !== undefined) payload.answer = answer;
    this.db.prepare('UPDATE events SET payload = ? WHERE id = ?').run(JSON.stringify(payload), row.id);
    return true;
  }

  /** Pending proactive suggestions from the watcher (oldest first). */
  pendingSuggestions(): EventRow[] {
    return this.all().filter((r) => r.kind === 'suggestion' && r.payload.status === 'pending');
  }

  /** Human decision on a suggestion. The agent proposes; the human disposes. */
  decideSuggestion(suggestionId: number, decision: 'accepted' | 'dismissed'): boolean {
    const rows = this.db
      .prepare("SELECT * FROM events WHERE kind = 'suggestion' ORDER BY id")
      .all() as any[];
    const row = rows.find((r) => JSON.parse(r.payload).suggestion_id === suggestionId);
    if (!row) return false;
    const payload = { ...JSON.parse(row.payload), status: decision, feedback: decision };
    this.db.prepare('UPDATE events SET payload = ? WHERE id = ?').run(JSON.stringify(payload), row.id);
    return true;
  }

  recent(kind: string, limit = 10): EventRow[] {
    const rows = this.db
      .prepare('SELECT * FROM events WHERE kind = ? ORDER BY id DESC LIMIT ?')
      .all(kind, limit) as any[];
    return rows.map((r) => ({ id: r.id, ts: r.ts, kind: r.kind, payload: JSON.parse(r.payload) }));
  }

  private all(): EventRow[] {
    const rows = this.db.prepare('SELECT * FROM events ORDER BY id').all() as any[];
    return rows.map((r) => ({ id: r.id, ts: r.ts, kind: r.kind, payload: JSON.parse(r.payload) }));
  }

  /** Uplift metrics — the numbers that go on the demo GIF overlay. */
  metrics() {
    const rows = this.all();
    const chats = rows.filter((r) => r.kind === 'chat');
    const withFeedback = chats.filter((r) => r.payload.feedback);
    const accepted = withFeedback.filter((r) => r.payload.feedback === 'accepted').length;
    const suggestions = rows.filter((r) => r.kind === 'suggestion');
    return {
      total_events: rows.length,
      chats: chats.length,
      corrections: rows.filter((r) => r.kind === 'correction').length,
      feedback_given: withFeedback.length,
      accepted,
      dismissed: withFeedback.length - accepted,
      acceptance_rate: withFeedback.length ? accepted / withFeedback.length : null,
      suggestions_total: suggestions.length,
      suggestions_pending: suggestions.filter((s) => s.payload.status === 'pending').length,
      proactive_saves: suggestions.filter((s) => s.payload.status === 'accepted').length,
      suggestions_dismissed: suggestions.filter((s) => s.payload.status === 'dismissed').length,
    };
  }
}
