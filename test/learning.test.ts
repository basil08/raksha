import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Memory } from '../src/memory.ts';
import { addRule, loadPreferences, removeRule } from '../src/preferences.ts';
import { runConsolidation } from '../src/consolidate.ts';
import type { ChatFn } from '../src/model.ts';

let memory: Memory;
let prefs: string;
const reply = (o: unknown): ChatFn => async () => ({ provider: 'fake', text: JSON.stringify(o) });

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'raksha-learn-'));
  prefs = process.env.RAKSHA_PREFS = join(dir, 'preferences.yaml');
  memory = new Memory(join(dir, 'test.db'));
});

test('a typo in preferences.yaml never costs you your rules', () => {
  const broken = 'version: 1\nrules:\n  - id: rule-001\n    text: "precious rule\n';
  writeFileSync(prefs, broken);
  assert.throws(() => addRule('new', 'test'), /nothing was changed/);
  assert.equal(readFileSync(prefs, 'utf8'), broken);
  writeFileSync(prefs, 'version: 1\n');
  assert.throws(() => loadPreferences(), /rules/);
});

test('rule ids stay unique after forgetting', () => {
  addRule('a', 't'); addRule('b', 't'); removeRule('rule-001');
  assert.equal(addRule('c', 't').id, 'rule-003');
  removeRule('rule-003');
  assert.deepEqual(loadPreferences().rules.map((r) => r.text), ['b']);
});

test('a model outage does not lose what there was to learn', async () => {
  memory.log('chat', { chat_id: 1, message: 'learn me', reply: 'x' });
  await runConsolidation(memory, async () => { throw new Error('down'); });
  await runConsolidation(memory, async () => ({ provider: 'fake', text: 'not json' }));
  assert.equal((await runConsolidation(memory, reply({}))).scanned, 1);
  assert.equal((await runConsolidation(memory, reply({}))).scanned, 0);
});

test('events that arrive while the model is thinking are kept for next time', async () => {
  memory.log('chat', { chat_id: 1, message: 'one', reply: 'x' });
  await runConsolidation(memory, async () => {
    memory.log('chat', { chat_id: 2, message: 'two', reply: 'y' });
    return { provider: 'fake', text: '{}' };
  });
  assert.equal((await runConsolidation(memory, reply({}))).scanned, 1);
});

test('what you turned down is not offered again', async () => {
  const model = reply({ candidates: [{ text: 'Prefer tea over coffee' }, { text: 'Prefer tea over coffee' }], questions: [] });
  memory.log('chat', { chat_id: 1, message: 'm', reply: 'r' });
  assert.equal((await runConsolidation(memory, model)).candidates, 1);
  memory.decideCandidate(1, 'rejected');
  memory.log('chat', { chat_id: 2, message: 'm', reply: 'r' });
  assert.equal((await runConsolidation(memory, model)).candidates, 0);
});

test('a contradiction is offered for review and names the rule it opposes', async () => {
  addRule('Always send plant reminders', 'test');
  memory.log('chat', { chat_id: 1, message: 'm', reply: 'r' });
  await runConsolidation(memory, reply({ candidates: [{ text: 'Never send plant reminders', evidence: 'said so' }] }));
  assert.match(memory.pendingCandidates()[0].payload.evidence, /said so\. Goes against your rule "Always send plant reminders"/);
});
