import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import type { PreferencesFile, PreferenceRule } from './types.ts';

export function prefsPath(): string {
  return process.env.RAKSHA_PREFS ?? new URL('../preferences.yaml', import.meta.url).pathname;
}

export function loadPreferences(): PreferencesFile {
  let raw: string;
  try {
    raw = readFileSync(prefsPath(), 'utf8');
  } catch (e: any) {
    if (e.code === 'ENOENT') return { version: 1, rules: [] };
    throw e;
  }
  // A file we can't read must stop us. Treating it as empty would ignore every
  // rule, and the next thing learned would overwrite them all.
  let doc: any;
  try {
    doc = parse(raw);
  } catch (e: any) {
    throw new Error(`preferences.yaml has a mistake in it, so nothing was changed. ${e.message}`);
  }
  if (doc === null) return { version: 1, rules: [] };
  if (!Array.isArray(doc?.rules)) {
    throw new Error('preferences.yaml needs a "rules:" list, so nothing was changed.');
  }
  return doc as PreferencesFile;
}

export function savePreferences(prefs: PreferencesFile): void {
  // Write beside it, then swap, so a crash can't leave half a file.
  const tmp = `${prefsPath()}.tmp`;
  writeFileSync(tmp, stringify(prefs));
  renameSync(tmp, prefsPath());
}

/** Append a rule with full provenance. Core (always-injected) at confidence >= 0.5. */
export function addRule(text: string, source: string, evidence?: string, confidence = 0.8): PreferenceRule {
  const prefs = loadPreferences();
  const lastId = Math.max(0, ...prefs.rules.map((r) => Number(/^rule-(\d+)$/.exec(r.id)?.[1] ?? 0)));
  const rule: PreferenceRule = {
    id: `rule-${String(lastId + 1).padStart(3, '0')}`,
    text,
    core: confidence >= 0.5,
    confidence,
    provenance: {
      learned_at: new Date().toISOString(),
      source,
      evidence,
    },
  };
  prefs.rules.push(rule);
  savePreferences(prefs);
  return rule;
}

/** Explicit correction from the user → new core rule with provenance. */
export function addCorrection(text: string): PreferenceRule {
  return addRule(text, 'explicit_correction', text, 1.0);
}

/** The always-injected subset: core rules, highest confidence first. */
export function coreRules(prefs: PreferencesFile, limit = 20): PreferenceRule[] {
  return prefs.rules
    .filter((r) => r.core)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit);
}

/** Forget a rule by id — delete a line and the agent forgets. */
export function removeRule(id: string): boolean {
  const prefs = loadPreferences();
  const before = prefs.rules.length;
  prefs.rules = prefs.rules.filter((r) => r.id !== id);
  if (prefs.rules.length === before) return false;
  savePreferences(prefs);
  return true;
}
