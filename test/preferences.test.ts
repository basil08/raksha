import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'raksha-prefs-'));
  process.env.RAKSHA_PREFS = join(dir, 'preferences.yaml');
});

test('loadPreferences returns empty file when missing', async () => {
  const { loadPreferences } = await import('../src/preferences.ts');
  const prefs = loadPreferences();
  assert.equal(prefs.version, 1);
  assert.deepEqual(prefs.rules, []);
});

test('addCorrection appends a core rule with provenance and persists it', async () => {
  const { addCorrection, loadPreferences } = await import('../src/preferences.ts');
  const rule = addCorrection('Never remind me about plants');
  assert.equal(rule.core, true);
  assert.equal(rule.confidence, 1.0);
  assert.equal(rule.provenance.source, 'explicit_correction');
  const prefs = loadPreferences();
  assert.equal(prefs.rules.length, 1);
  assert.equal(prefs.rules[0].text, 'Never remind me about plants');
});

test('addRule marks low-confidence rules as non-core', async () => {
  const { addRule, coreRules, loadPreferences } = await import('../src/preferences.ts');
  addRule('Prefers concise replies', 'consolidation', 'evidence', 0.3);
  addRule('Always end with buddy', 'consolidation', 'evidence', 0.9);
  const prefs = loadPreferences();
  assert.equal(prefs.rules[0].core, false);
  assert.equal(prefs.rules[1].core, true);
  const core = coreRules(prefs);
  assert.equal(core.length, 1);
  assert.equal(core[0].text, 'Always end with buddy');
});

test('coreRules sorts by confidence and respects the limit', async () => {
  const { addRule, coreRules, loadPreferences } = await import('../src/preferences.ts');
  addRule('rule a', 'test', undefined, 0.5);
  addRule('rule b', 'test', undefined, 0.9);
  addRule('rule c', 'test', undefined, 0.7);
  const core = coreRules(loadPreferences(), 2);
  assert.deepEqual(core.map((r) => r.text), ['rule b', 'rule c']);
});

test('cleanup', () => {
  rmSync(dir, { recursive: true, force: true });
});
