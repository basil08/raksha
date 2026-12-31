import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Memory } from '../src/memory.ts';

let dir: string;
let memory: Memory;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'raksha-mem-'));
  memory = new Memory(join(dir, 'test.db'));
});

test('log and get round-trip', () => {
  const id = memory.log('chat', { chat_id: 1, message: 'hi', reply: 'hello' });
  const row = memory.get(id);
  assert.equal(row?.kind, 'chat');
  assert.equal(row?.payload.message, 'hi');
});

test('chat feedback uses the chat-ordinal id, not the event id', () => {
  memory.log('correction', { rule: 'x' }); // consumes event id 1
  memory.log('chat', { chat_id: 1, message: 'a', reply: 'b' }); // event id 2
  memory.log('chat', { chat_id: 2, message: 'c', reply: 'd' }); // event id 3
  memory.setChatFeedback(2, true);
  const m = memory.metrics();
  assert.equal(m.chats, 2);
  assert.equal(m.feedback_given, 1);
  assert.equal(m.accepted, 1);
  assert.equal(m.acceptance_rate, 1);
});

test('suggestion decisions update metrics', () => {
  memory.log('suggestion', { suggestion_id: 1, file: 'a.pdf', proposal: 'file it', status: 'pending' });
  memory.log('suggestion', { suggestion_id: 2, file: 'b.pdf', proposal: 'ignore', status: 'pending' });
  assert.equal(memory.pendingSuggestions().length, 2);
  assert.equal(memory.decideSuggestion(1, 'accepted'), true);
  assert.equal(memory.decideSuggestion(99, 'accepted'), false);
  const m = memory.metrics();
  assert.equal(m.proactive_saves, 1);
  assert.equal(m.suggestions_pending, 1);
});

test('consolidation watermark and since()', () => {
  memory.log('chat', { chat_id: 1, message: 'old', reply: 'x' }, '2026-01-01T00:00:00.000Z');
  memory.log('consolidation_tick', { scanned: 1 }, '2026-01-02T00:00:00.000Z');
  memory.log('chat', { chat_id: 2, message: 'new', reply: 'y' }, '2026-01-03T00:00:00.000Z');
  const since = memory.lastConsolidationTs();
  assert.ok(since.length > 0);
  const events = memory.since(since);
  // the tick itself plus the newer chat
  assert.ok(events.some((e) => e.kind === 'consolidation_tick'));
  assert.ok(events.some((e) => e.payload.message === 'new'));
  assert.ok(!events.some((e) => e.payload.message === 'old'));
});

test('candidate review queue', () => {
  memory.log('candidate', { candidate_id: 1, type: 'preference', text: 'rule', status: 'pending' });
  memory.log('candidate', { candidate_id: 2, type: 'question', text: 'q?', status: 'pending' });
  assert.equal(memory.pendingCandidates().length, 2);
  assert.equal(memory.decideCandidate(1, 'accepted'), true);
  assert.equal(memory.decideCandidate(2, 'answered', 'my answer'), true);
  assert.equal(memory.pendingCandidates().length, 0);
  const answered = memory.since('1970-01-01').find((e) => e.payload.candidate_id === 2);
  assert.equal(answered?.payload.answer, 'my answer');
});

test('cleanup', () => {
  rmSync(dir, { recursive: true, force: true });
});
