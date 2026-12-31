import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { statSync } from 'node:fs';
import { basename } from 'node:path';
import { loadPreferences, addCorrection, addRule, removeRule, coreRules } from './preferences.ts';
import { Memory } from './memory.ts';
import { chat, provider } from './model.ts';
import { startWatcher } from './watcher.ts';
import { runConsolidation } from './consolidate.ts';
import { generateBriefing, latestBriefing, briefingStale } from './briefing.ts';

const PORT = Number(process.env.RAKSHA_PORT ?? 8787);
function systemPrompt(memory: Memory): string {
  const prefs = loadPreferences();
  const rules = coreRules(prefs);
  const recent = memory
    .recent('chat', 5)
    .map((r) => `  user: ${r.payload.message}`)
    .join('\n');
  return [
    'You are Raksha Buddy, a proactive personal agent that learns your preferences over time.',
    'Standing preferences (always follow these):',
    ...(rules.length ? rules.map((r) => `- ${r.text}`) : ['- (none yet)']),
    recent ? `Recent context:\n${recent}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function handleChat(memory: Memory, body: any) {
  const message = String(body.message ?? '');
  const { text, provider: prov } = await chat(systemPrompt(memory), message);
  // Chat interactions get their own ordinal id space (corrections and other
  // events don't consume chat ids), so feedback targets stay stable.
  const chatId = memory.countKind('chat') + 1;
  memory.log('chat', { chat_id: chatId, message, reply: text, provider: prov });
  return { id: chatId, reply: text, provider: prov };
}

/**
 * A new file appeared in the watched folder → ask the model for ONE concrete
 * proposed action (informed by standing preferences) → store as a pending
 * suggestion. Nothing is executed without a human decision.
 */
async function handleNewFile(memory: Memory, filePath: string) {
  const name = basename(filePath);
  let size = 0;
  try {
    size = statSync(filePath).size;
  } catch {}
  const user =
    `A new file just appeared in my watched folder: "${name}" (${size} bytes, path: ${filePath}). ` +
    `Based on my standing preferences, suggest ONE concrete action I could take with this file, ` +
    `in one or two sentences. If no action is needed, reply exactly: no action needed.`;
  try {
    const { text } = await chat(systemPrompt(memory), user);
    if (/^\s*no action needed\.?\s*$/i.test(text)) {
      memory.log('watcher_event', { file: name, path: filePath, outcome: 'no_action' });
      return;
    }
    const suggestionId = memory.countKind('suggestion') + 1;
    memory.log('suggestion', {
      suggestion_id: suggestionId,
      file: name,
      path: filePath,
      size,
      proposal: text,
      status: 'pending',
    });
    console.log(`⚡ suggestion #${suggestionId}: ${name} → ${text}`);
  } catch (e: any) {
    console.error(`watcher: model call failed for ${name}: ${e.message}`);
    memory.log('watcher_event', { file: name, path: filePath, outcome: 'error', error: String(e?.message ?? e) });
  }
}

function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function send(res: ServerResponse, code: number, obj: unknown) {
  res.writeHead(code, {
    'content-type': 'application/json',
    // CORS: the Tauri webview (and any local client) calls this daemon cross-origin
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  });
  res.end(JSON.stringify(obj));
}

export function startDaemon(opts: { port?: number } = {}): Server {
  const memory = Memory.shared();
  const port = opts.port ?? PORT;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'content-type',
          'access-control-allow-methods': 'GET,POST,OPTIONS',
        });
        return res.end();
      }
      if (req.method === 'GET' && url.pathname === '/health') {
        return send(res, 200, { ok: true, provider: provider() });
      }
      if (req.method === 'GET' && url.pathname === '/status') {
        const last = memory.recent('chat', 1)[0];
        const pending = memory.pendingSuggestions();
        const lastSuggestion = pending[pending.length - 1];
        return send(res, 200, {
          ok: true,
          provider: provider(),
          last_interaction: last
            ? {
                id: last.payload.chat_id ?? last.id,
                reply: last.payload.reply,
                feedback: last.payload.feedback ?? null,
              }
            : null,
          pending_suggestions: pending.length,
          pending_review: memory.pendingCandidates().length,
          last_suggestion: lastSuggestion
            ? {
                id: lastSuggestion.payload.suggestion_id,
                file: lastSuggestion.payload.file,
                proposal: lastSuggestion.payload.proposal,
              }
            : null,
          metrics: memory.metrics(),
        });
      }
      if (req.method === 'GET' && url.pathname === '/preferences') {
        return send(res, 200, loadPreferences());
      }
      if (req.method === 'GET' && url.pathname === '/metrics') {
        return send(res, 200, memory.metrics());
      }
      if (req.method === 'POST' && url.pathname === '/chat') {
        return send(res, 200, await handleChat(memory, await readBody(req)));
      }
      if (req.method === 'POST' && url.pathname === '/feedback') {
        const body = await readBody(req);
        memory.setChatFeedback(Number(body.id), Boolean(body.accepted));
        return send(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/preferences/correct') {
        const body = await readBody(req);
        const rule = addCorrection(String(body.rule ?? ''));
        memory.log('correction', { rule: rule.text, id: rule.id });
        return send(res, 200, { ok: true, rule });
      }
      if (req.method === 'GET' && url.pathname === '/suggestions') {
        return send(res, 200, memory.pendingSuggestions());
      }
      if (req.method === 'POST' && url.pathname === '/suggestions/decide') {
        const body = await readBody(req);
        const ok = memory.decideSuggestion(
          Number(body.id),
          body.decision === 'accept' ? 'accepted' : 'dismissed',
        );
        return send(res, ok ? 200 : 404, { ok });
      }
      if (req.method === 'POST' && url.pathname === '/consolidate') {
        return send(res, 200, await runConsolidation(memory));
      }
      if (req.method === 'GET' && url.pathname === '/review') {
        return send(res, 200, memory.pendingCandidates());
      }
      if (req.method === 'POST' && url.pathname === '/review/decide') {
        const body = await readBody(req);
        const id = Number(body.id);
        const item = memory.pendingCandidates().find((c) => c.payload.candidate_id === id);
        if (!item) return send(res, 404, { ok: false, error: 'no pending item with that id' });
        const decision = String(body.decision ?? '');
        if (decision === 'accept' && item.payload.type === 'preference') {
          const rule = addRule(
            item.payload.text,
            'consolidation',
            item.payload.evidence,
            Number(item.payload.confidence) || 0.8,
          );
          memory.decideCandidate(id, 'accepted');
          return send(res, 200, { ok: true, rule });
        }
        if (decision === 'reject') {
          memory.decideCandidate(id, 'rejected');
          return send(res, 200, { ok: true });
        }
        if (decision === 'answer' && item.payload.type === 'question' && body.answer) {
          const rule = addRule(String(body.answer), 'user_answer', `answer to: ${item.payload.text}`, 1.0);
          memory.decideCandidate(id, 'answered', String(body.answer));
          return send(res, 200, { ok: true, rule });
        }
        return send(res, 400, { ok: false, error: 'invalid decision for this item' });
      }
      if (req.method === 'GET' && url.pathname === '/briefing') {
        return send(res, 200, { briefing: latestBriefing(memory) });
      }
      if (req.method === 'POST' && url.pathname === '/briefing') {
        return send(res, 200, { briefing: { text: await generateBriefing(memory), ts: new Date().toISOString() } });
      }
      if (req.method === 'GET' && url.pathname === '/chats') {
        return send(res, 200, memory.recent('chat', 30).reverse());
      }
      if (req.method === 'POST' && url.pathname === '/preferences/forget') {
        const body = await readBody(req);
        const ok = removeRule(String(body.id ?? ''));
        if (ok) memory.log('forget', { id: body.id });
        return send(res, ok ? 200 : 404, { ok });
      }
      return send(res, 404, { error: 'not found' });
    } catch (e: any) {
      return send(res, 500, { error: String(e?.message ?? e) });
    }
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Raksha Buddy daemon on http://127.0.0.1:${port} (provider: ${provider()})`);
  });

  // Proactive surface #1: folder watcher → suggestions (human approves).
  startWatcher((filePath) => {
    void handleNewFile(memory, filePath);
  });

  // The sleep job: real consolidation on an interval (default 6h, env
  // RAKSHA_CONSOLIDATE_MS). Candidates go to the review queue — never applied
  // without a human.
  const consolidateMs = Number(process.env.RAKSHA_CONSOLIDATE_MS ?? 6 * 3600_000);
  const consolidator = setInterval(() => {
    runConsolidation(memory).catch((e) => console.error('consolidation failed:', e));
  }, consolidateMs);
  consolidator.unref?.();

  // Proactive surface #2: a fresh morning briefing at startup if the last one
  // is older than 12h.
  setTimeout(() => {
    if (briefingStale(memory)) {
      generateBriefing(memory)
        .then((text) => console.log(`☀ briefing: ${text}`))
        .catch((e) => console.error('briefing failed:', e));
    }
  }, 5000).unref?.();

  return server;
}
