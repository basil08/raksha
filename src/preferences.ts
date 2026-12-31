import { readFileSync, writeFileSync } from 'node:fs';
import { parse, stringify } from 'yaml';
import type { PreferencesFile, PreferenceRule } from './types.ts';

export function prefsPath(): string {
  return process.env.RAKSHA_PREFS ?? new URL('../preferences.yaml', import.meta.url).pathname;
}

export function loadPreferences(): PreferencesFile {
  try {
    const doc = parse(readFileSync(prefsPath(), 'utf8'));
    if (!doc || !Array.isArray(doc.rules)) throw new Error('bad preferences file');
    return doc as PreferencesFile;
  } catch {
    return { version: 1, rules: [] };
  }
}

export function savePreferences(prefs: PreferencesFile): void {
  writeFileSync(prefsPath(), stringify(prefs));
}

/** Append a rule with full provenance. Core (always-injected) at confidence >= 0.5. */
export function addRule(text: string, source: string, evidence?: string, confidence = 0.8): PreferenceRule {
  const prefs = loadPreferences();
  const rule: PreferenceRule = {
    id: `rule-${String(prefs.rules.length + 1).padStart(3, '0')}`,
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
