/**
 * Model gateway — the L0 intelligence engine.
 *
 * Providers:
 *   - "stub"  (default): deterministic local replies that echo the injected
 *              preferences, so the learning loop is demoable with zero setup.
 *   - "local": any OpenAI-compatible local model server. Set
 *              RAKSHA_MODEL_PROVIDER=local, and optionally RAKSHA_MODEL_URL
 *              (default http://127.0.0.1:8000/v1) and RAKSHA_MODEL_NAME.
 */
export type Provider = 'stub' | 'local';

/** Injectable chat function — tests substitute a fake; production uses `chat`. */
export type ChatFn = (system: string, user: string) => Promise<{ text: string; provider: string }>;

export function provider(): Provider {
  return (process.env.RAKSHA_MODEL_PROVIDER as Provider) ?? 'stub';
}

export const chat: ChatFn = async (system: string, user: string) => {
  const p = provider();

  if (p === 'local') {
    const base = process.env.RAKSHA_MODEL_URL ?? 'http://127.0.0.1:8000/v1';
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.RAKSHA_MODEL_NAME ?? 'local-model',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`model server error ${res.status}: ${await res.text()}`);
    const data: any = await res.json();
    return { text: data.choices?.[0]?.message?.content ?? '', provider: 'local' };
  }

  // stub provider — references the injected standing preferences so a
  // correction visibly changes the next reply (the learning-loop demo).
  const rules = system.split('\n').filter((l) => l.startsWith('- '));
  const latest = rules.length ? rules[rules.length - 1].slice(2) : null;
  return {
    text:
      `[stub] Noted: "${user}". Holding ${rules.length} standing preference(s)` +
      (latest ? ` — most recent: "${latest}"` : '') +
      `. (For real replies: start a local OpenAI-compatible model server,` +
      ` then set RAKSHA_MODEL_PROVIDER=local.)`,
    provider: 'stub',
  };
};
