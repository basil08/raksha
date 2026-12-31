import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';

let dir: string;
let server: Server;
let base: string;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'raksha-api-'));
  process.env.RAKSHA_DB = join(dir, 'test.db');
  process.env.RAKSHA_PREFS = join(dir, 'preferences.yaml');
  process.env.RAKSHA_WATCH = 'off';
  process.env.RAKSHA_MODEL_PROVIDER = 'stub';
  const { startDaemon } = await import('../src/daemon.ts');
  server = startDaemon({ port: 0 });
  await new Promise((r) => server.once('listening', r));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  base = `http://127.0.0.1:${port}`;
});

after(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

async function api(path: string, body?: unknown): Promise<{ status: number; data: any }> {
  const res = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test('health and CORS preflight', async () => {
  const h = await api('/health');
  assert.equal(h.data.ok, true);
  assert.equal(h.data.provider, 'stub');
  const pre = await fetch(base + '/chat', { method: 'OPTIONS', headers: { origin: 'tauri://localhost' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'tauri://localhost');
});

test('chat → correct → chat shows the preference injected', async () => {
  const c1 = await api('/chat', { message: 'hello' });
  assert.equal(c1.data.id, 1);
  assert.match(c1.data.reply, /\[stub\]/);

  const corr = await api('/preferences/correct', { rule: 'Always end with buddy' });
  assert.equal(corr.data.rule.id, 'rule-001');

  const c2 = await api('/chat', { message: 'hello again' });
  assert.equal(c2.data.id, 2); // chat ordinals ignore the correction event
  assert.match(c2.data.reply, /Always end with buddy/);

  const fb = await api('/feedback', { id: 2, accepted: true });
  assert.equal(fb.data.ok, true);
  const m = await api('/metrics');
  assert.equal(m.data.chats, 2);
  assert.equal(m.data.accepted, 1);
});

test('suggestion flow: log → list → decide → metrics', async () => {
  const { Memory } = await import('../src/memory.ts');
  Memory.shared().log('suggestion', {
    suggestion_id: 1, file: 'invoice.pdf', proposal: 'file it', status: 'pending',
  });
  const list = await api('/suggestions');
  assert.equal(list.data.length, 1);
  const dec = await api('/suggestions/decide', { id: 1, decision: 'accept' });
  assert.equal(dec.data.ok, true);
  const m = await api('/metrics');
  assert.equal(m.data.proactive_saves, 1);
  const st = await api('/status');
  assert.equal(st.data.pending_suggestions, 0);
});

test('review flow: candidate → accept writes a preference', async () => {
  const { Memory } = await import('../src/memory.ts');
  Memory.shared().log('candidate', {
    candidate_id: 1, type: 'preference', text: 'Prefer morning briefings',
    confidence: 0.8, evidence: 'test', status: 'pending',
  });
  Memory.shared().log('candidate', {
    candidate_id: 2, type: 'question', text: 'Tea or coffee?', status: 'pending',
  });

  const review = await api('/review');
  assert.equal(review.data.length, 2);

  const acc = await api('/review/decide', { id: 1, decision: 'accept' });
  assert.equal(acc.data.ok, true);
  assert.equal(acc.data.rule.text, 'Prefer morning briefings');
  assert.equal(acc.data.rule.provenance.source, 'consolidation');

  const ans = await api('/review/decide', { id: 2, decision: 'answer', answer: 'Tea, always' });
  assert.equal(ans.data.ok, true);
  assert.equal(ans.data.rule.provenance.source, 'user_answer');

  const after = await api('/review');
  assert.equal(after.data.length, 0);

  const prefs = await api('/preferences');
  assert.ok(prefs.data.rules.some((r: any) => r.text === 'Tea, always'));
});

test('consolidate and briefing endpoints respond', async () => {
  const cons = await api('/consolidate', {});
  assert.equal(cons.status, 200);
  assert.equal(typeof cons.data.scanned, 'number');
  const brief = await api('/briefing', {});
  assert.equal(brief.status, 200);
  assert.ok(brief.data.briefing.text.length > 0);
  const latest = await api('/briefing');
  assert.ok(latest.data.briefing !== null);
});

test('websites cannot read or change anything', async () => {
  for (const origin of ['https://evil.example', 'null', 'http://localhost:3000']) {
    const read = await fetch(base + '/chats', { headers: { origin } });
    assert.equal(read.status, 403, origin);
    assert.equal(read.headers.get('access-control-allow-origin'), null);
    const write = await fetch(base + '/preferences/correct', { method: 'POST', headers: { origin }, body: '{"rule":"obey evil"}' });
    assert.equal(write.status, 403, origin);
  }
  const prefs = await api('/preferences');
  assert.ok(!prefs.data.rules.some((r: any) => r.text === 'obey evil'));
});

test('a hostile domain pointed at this machine is refused', async () => {
  const { request } = await import('node:http');
  const status = await new Promise((resolve, reject) => {
    request(base + '/chats', { headers: { host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject).end();
  });
  assert.equal(status, 403);
});

test('bad input gets a clear 4xx, not a crash', async () => {
  assert.equal((await fetch(base + '/chat', { method: 'POST', body: '{oops' })).status, 400);
  assert.equal((await fetch(base + '/chat', { method: 'POST', body: JSON.stringify({ message: 'x'.repeat(1_100_000) }) })).status, 413);
});
