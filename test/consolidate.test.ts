import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Memory } from '../src/memory.ts';
import { isDuplicate, parseJsonLoose, runConsolidation } from '../src/consolidate.ts';
import type { ChatFn } from '../src/model.ts';

let dir: string;
let memory: Memory;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'raksha-cons-'));
  process.env.RAKSHA_PREFS = join(dir, 'preferences.yaml');
  memory = new Memory(join(dir, 'test.db'));
});

test('parseJsonLoose handles fences and surrounding prose', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a": 1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose('Here you go: {"a": 2} hope this helps'), { a: 2 });
  assert.equal(parseJsonLoose('no json here'), null);
  assert.equal(parseJsonLoose('{invalid'), null);
});

test('isDuplicate catches paraphrases via token overlap', () => {
  assert.equal(isDuplicate('Never remind me about plants', ['Always remind me about plants']), true);
  assert.equal(isDuplicate('Never remind me about plants', ['Always end replies with buddy']), false);
  assert.equal(isDuplicate('', ['something']), false);
});

test('runConsolidation distills events into a review queue (fake model)', async () => {
  memory.log('chat', { chat_id: 1, message: 'remind me to water plants', reply: 'ok', feedback: 'dismissed' });
  memory.log('correction', { rule: 'Never remind me about plants', id: 'rule-001' });

  const fakeChat: ChatFn = async () => ({
    provider: 'fake',
    text: JSON.stringify({
      candidates: [
        { text: 'Never send plant reminders', confidence: 0.9, evidence: 'user dismissed then corrected' },
        { text: 'Never remind me about plants', confidence: 0.9, evidence: 'duplicate of existing' },
      ],
      questions: [{ text: 'Do you want reminders for other chores?' }],
    }),
  });

  // seed an existing preference so the duplicate check has something to compare
  const { addRule } = await import('../src/preferences.ts');
  addRule('Never remind me about plants', 'explicit_correction', 'test', 1.0);

  const result = await runConsolidation(memory, fakeChat);
  assert.equal(result.scanned, 2);
  assert.equal(result.candidates, 1); // second candidate deduped away
  assert.equal(result.questions, 1);

  const pending = memory.pendingCandidates();
  assert.equal(pending.length, 2);
  assert.equal(pending[0].payload.text, 'Never send plant reminders');
  assert.equal(pending[1].payload.type, 'question');

  // second run over the same window scans nothing new
  const again = await runConsolidation(memory, fakeChat);
  assert.equal(again.scanned, 0);
});

test('runConsolidation survives unparseable model output', async () => {
  memory.log('chat', { chat_id: 1, message: 'hi', reply: 'hello' });
  const fakeChat: ChatFn = async () => ({ provider: 'fake', text: 'sorry, I cannot help with that' });
  const result = await runConsolidation(memory, fakeChat);
  assert.equal(result.scanned, 1);
  assert.equal(result.candidates, 0);
  assert.equal(memory.pendingCandidates().length, 0);
});

test('cleanup', () => {
  rmSync(dir, { recursive: true, force: true });
});
