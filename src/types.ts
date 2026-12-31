export interface Provenance {
  learned_at: string;
  source: string;
  evidence?: string;
}

export interface PreferenceRule {
  id: string;
  text: string;
  core: boolean;
  confidence: number;
  provenance: Provenance;
}

export interface PreferencesFile {
  version: number;
  rules: PreferenceRule[];
}
