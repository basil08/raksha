/* Raksha — thin client to the local daemon (127.0.0.1:8787).
   One brain, many bodies: all intelligence lives in the daemon. */

const DAEMON = 'http://127.0.0.1:8787';
const $ = (id) => document.getElementById(id);

async function api(path, body, method) {
  const res = await fetch(DAEMON + path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `${res.status}`;
    try { msg = (await res.json()).error ?? msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/* ---------- Routing ---------- */
const VIEWS = ['today', 'chat', 'learn'];
let currentView = 'today';

function showView(name) {
  if (!VIEWS.includes(name)) name = 'today';
  currentView = name;
  for (const v of VIEWS) {
    $(`view-${v}`).classList.toggle('hidden', v !== name);
    document.querySelector(`.nav-item[data-view="${v}"]`).classList.toggle('active', v === name);
  }
  if (name === 'today') refreshToday();
  if (name === 'chat') loadThread();
  if (name === 'learn') refreshLearn();
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    // Changing the hash fires hashchange, which shows the view. Only call
    // showView directly when the hash is already right, or it loads twice.
    const view = btn.dataset.view;
    if (location.hash.slice(1) === view) showView(view);
    else location.hash = view;
  });
});
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

/* ---------- Status polling ---------- */
let lastStatus = null;

async function refreshStatus() {
  try {
    const s = await api('/status');
    lastStatus = s;
    $('status').className = 'status ok';
    $('status-text').textContent = `local · ${s.provider === 'local' ? 'local model' : s.provider}`;
    const reviewCount = s.pending_review ?? 0;
    const badge = $('review-badge');
    badge.textContent = reviewCount;
    badge.classList.toggle('hidden', reviewCount === 0);
    if (currentView === 'today') renderToday(s);
  } catch {
    $('status').className = 'status bad';
    $('status-text').textContent = 'daemon offline';
  }
}

/* ---------- Today ---------- */
function renderToday(s) {
  const m = s.metrics;
  $('stat-chats').textContent = m.chats;
  $('stat-corrections').textContent = m.corrections;
  $('stat-acceptance').textContent = m.acceptance_rate === null ? '–' : `${Math.round(m.acceptance_rate * 100)}%`;
  $('stat-saves').textContent = m.proactive_saves;
  $('suggestions-count').textContent = s.pending_suggestions ? `${s.pending_suggestions} pending` : '';
  renderSuggestions(s);
}

async function refreshToday() {
  await refreshStatus();
  loadBriefing();
}

function renderSuggestions(s) {
  const list = $('suggestions-list');
  list.textContent = '';
  if (!s.pending_suggestions) {
    list.appendChild(el('p', 'empty', 'Nothing awaiting your word. Enjoy the quiet.'));
    return;
  }
  api('/suggestions').then((items) => {
    list.textContent = '';
    for (const item of items) {
      const p = item.payload;
      const row = el('div', 'row');
      row.appendChild(el('div', 'row-title', p.file));
      row.appendChild(el('p', 'row-body', p.proposal));
      const actions = el('div', 'row-actions');
      const approve = el('button', 'btn-gold btn-sm', 'Approve');
      approve.onclick = () => decideSuggestion(p.suggestion_id, 'accept');
      const dismiss = el('button', 'btn-ghost btn-sm', 'Not now');
      dismiss.onclick = () => decideSuggestion(p.suggestion_id, 'dismiss');
      actions.appendChild(approve);
      actions.appendChild(dismiss);
      row.appendChild(actions);
      list.appendChild(row);
    }
  });
}

async function decideSuggestion(id, decision) {
  await api('/suggestions/decide', { id, decision });
  refreshStatus();
}

async function loadBriefing() {
  try {
    const r = await api('/briefing');
    $('briefing-text').textContent = r.briefing
      ? r.briefing.text
      : 'No briefing yet — ask for a fresh one, or it will arrive on its own.';
  } catch {
    $('briefing-text').textContent = 'The daemon is offline.';
  }
}

$('briefing-refresh').addEventListener('click', async () => {
  $('briefing-text').textContent = 'Writing…';
  try {
    const r = await api('/briefing', {});
    $('briefing-text').textContent = r.briefing.text;
  } catch (e) {
    $('briefing-text').textContent = `Could not write a briefing: ${e.message}`;
  }
});

/* ---------- Conversation ---------- */
let threadLoaded = false;

function addMsg(role, text) {
  const thread = $('thread');
  const node = el('div', `msg ${role}`, text);
  thread.appendChild(node);
  thread.scrollTop = thread.scrollHeight;
}

async function loadThread() {
  if (threadLoaded) return;
  threadLoaded = true;
  try {
    const chats = await api('/chats');
    for (const c of chats) {
      addMsg('user', c.payload.message);
      addMsg('buddy', c.payload.reply);
    }
    if (!chats.length) addMsg('system', 'Say hello. It is listening.');
  } catch {
    addMsg('system', 'The daemon is offline — start it with: npm run daemon');
  }
}

$('chat-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('chat-input');
  const message = input.value.trim();
  if (!message) return;
  input.value = '';
  addMsg('user', message);
  try {
    const r = await api('/chat', { message });
    addMsg('buddy', r.reply);
  } catch (err) {
    addMsg('system', `Error: ${err.message}`);
  }
  refreshStatus();
});

/* ---------- What it knows ---------- */
async function refreshLearn() {
  await Promise.all([loadReview(), loadPrefs()]);
}

async function loadReview() {
  const list = $('review-list');
  list.textContent = '';
  let items = [];
  try {
    items = await api('/review');
  } catch {
    list.appendChild(el('p', 'empty', 'The daemon is offline.'));
    return;
  }
  if (!items.length) {
    list.appendChild(el('p', 'empty', 'Nothing awaiting your review. Let it sleep and reflect.'));
    return;
  }
  for (const item of items) {
    const p = item.payload;
    const row = el('div', 'row');
    if (p.type === 'question') {
      row.appendChild(el('div', 'row-title', p.text));
      row.appendChild(el('p', 'row-meta', 'a question it could not answer alone'));
      const form = el('form', 'answer-form');
      const input = el('input');
      input.placeholder = 'Your answer becomes a standing preference…';
      const submit = el('button', 'btn-gold btn-sm', 'Teach it');
      submit.type = 'submit';
      form.appendChild(input);
      form.appendChild(submit);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        await api('/review/decide', { id: p.candidate_id, decision: 'answer', answer: input.value.trim() });
        refreshLearn();
        refreshStatus();
      });
      row.appendChild(form);
      const reject = el('button', 'btn-quiet', 'dismiss question');
      reject.onclick = () => decideCandidate(p.candidate_id, 'reject');
      row.appendChild(reject);
    } else {
      row.appendChild(el('div', 'row-title', p.text));
      const meta = el('p', 'row-meta', `evidence: ${p.evidence || '—'}`);
      row.appendChild(meta);
      const meterRow = el('div', 'row-actions');
      const meter = el('div', 'meter');
      const fill = el('span');
      fill.style.width = `${Math.round((p.confidence ?? 0.5) * 100)}%`;
      meter.appendChild(fill);
      meterRow.appendChild(meter);
      meterRow.appendChild(el('span', 'card-count', `${Math.round((p.confidence ?? 0.5) * 100)}% sure`));
      row.appendChild(meterRow);
      const actions = el('div', 'row-actions');
      const accept = el('button', 'btn-gold btn-sm', 'Keep this');
      accept.onclick = () => decideCandidate(p.candidate_id, 'accept');
      const reject = el('button', 'btn-ghost btn-sm', 'Forget it');
      reject.onclick = () => decideCandidate(p.candidate_id, 'reject');
      actions.appendChild(accept);
      actions.appendChild(reject);
      row.appendChild(actions);
    }
    list.appendChild(row);
  }
}

async function decideCandidate(id, decision) {
  await api('/review/decide', { id, decision });
  refreshLearn();
  refreshStatus();
}

$('consolidate-btn').addEventListener('click', async () => {
  const btn = $('consolidate-btn');
  btn.textContent = 'Reflecting…';
  btn.disabled = true;
  try {
    const r = await api('/consolidate', {});
    addMsg('system', `Consolidation: scanned ${r.scanned} events → ${r.candidates} candidates, ${r.questions} questions.`);
    await refreshLearn();
    refreshStatus();
  } catch (e) {
    addMsg('system', `Consolidation failed: ${e.message}`);
  } finally {
    btn.textContent = 'Let it sleep & reflect';
    btn.disabled = false;
  }
});

async function loadPrefs() {
  const list = $('prefs-list');
  list.textContent = '';
  let prefs;
  try {
    prefs = await api('/preferences');
  } catch (e) {
    // Say what is wrong: a typo in preferences.yaml is theirs to fix.
    list.appendChild(el('p', 'empty', e instanceof TypeError ? 'The daemon is offline.' : e.message));
    return;
  }
  $('prefs-count').textContent = prefs.rules.length ? `${prefs.rules.length} learned` : '';
  if (!prefs.rules.length) {
    list.appendChild(el('p', 'empty', 'It knows nothing yet. Correct it once in conversation.'));
    return;
  }
  for (const r of prefs.rules) {
    const row = el('div', 'row');
    row.appendChild(el('div', 'row-title', r.text));
    row.appendChild(
      el('p', 'row-meta',
        `learned ${fmtDate(r.provenance.learned_at)} · via ${r.provenance.source} · ${Math.round(r.confidence * 100)}% sure${r.core ? '' : ' · not yet core'}`),
    );
    const forget = el('button', 'btn-quiet', 'forget this');
    forget.onclick = async () => {
      await api('/preferences/forget', { id: r.id });
      refreshLearn();
    };
    row.appendChild(forget);
    list.appendChild(row);
  }
}

/* ---------- Boot ---------- */
$('today-date').textContent = new Date().toLocaleDateString(undefined, {
  weekday: 'long', month: 'long', day: 'numeric',
});
showView(location.hash.slice(1) || 'today');
refreshStatus();
loadBriefing();
setInterval(refreshStatus, 4000);
