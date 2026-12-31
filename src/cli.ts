#!/usr/bin/env node
import { startDaemon } from './daemon.ts';

const DAEMON = process.env.RAKSHA_DAEMON_URL ?? 'http://127.0.0.1:8787';
const [cmd, ...rest] = process.argv.slice(2);

async function api(path: string, body?: unknown): Promise<any> {
  const res = await fetch(
    `${DAEMON}${path}`,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

const USAGE = `Raksha Buddy CLI — usage:
  node src/cli.ts daemon                  start the local daemon (menu bar talks to it)
  node src/cli.ts chat <message>          chat (standing preferences are injected automatically)
  node src/cli.ts correct <rule>          teach a standing preference (written to preferences.yaml)
  node src/cli.ts prefs                   list learned preferences with provenance
  node src/cli.ts feedback <id> accept|dismiss
  node src/cli.ts suggestions             list pending proactive suggestions from the watcher
  node src/cli.ts approve <id>            accept a suggestion (counts as a proactive save)
  node src/cli.ts dismiss <id>            dismiss a suggestion
  node src/cli.ts consolidate             run the sleep job now (distills events → review queue)
  node src/cli.ts review                  list items awaiting your review (candidates + questions)
  node src/cli.ts accept <id>             accept a review candidate into preferences.yaml
  node src/cli.ts reject <id>             reject a review candidate
  node src/cli.ts answer <id> <text>      answer a review question (becomes a preference)
  node src/cli.ts briefing                generate a fresh morning briefing
  node src/cli.ts stats                   uplift metrics (demo GIF overlay)`;

try {
  switch (cmd) {
    case 'daemon':
      startDaemon();
      break;
    case 'chat': {
      const r = await api('/chat', { message: rest.join(' ') });
      console.log(r.reply);
      console.log(`\n[interaction #${r.id} — feedback: node src/cli.ts feedback ${r.id} accept|dismiss]`);
      break;
    }
    case 'correct': {
      const r = await api('/preferences/correct', { rule: rest.join(' ') });
      console.log(`Learned ${r.rule.id}: "${r.rule.text}" (core, confidence ${r.rule.confidence})`);
      console.log('Written to preferences.yaml with provenance — it will be injected from the next message on.');
      break;
    }
    case 'prefs': {
      const p = await api('/preferences');
      if (!p.rules.length) console.log('(no preferences yet — teach one with: node src/cli.ts correct <rule>)');
      for (const r of p.rules) {
        console.log(`${r.id} [core=${r.core} conf=${r.confidence}] ${r.text}`);
        console.log(`    learned ${r.provenance.learned_at} via ${r.provenance.source}`);
      }
      break;
    }
    case 'feedback': {
      const [id, verdict] = rest;
      await api('/feedback', { id: Number(id), accepted: verdict === 'accept' });
      console.log(`Recorded "${verdict}" for interaction #${id}`);
      break;
    }
    case 'stats':
      console.log(JSON.stringify(await api('/metrics'), null, 2));
      break;
    case 'consolidate': {
      const r = await api('/consolidate', {});
      console.log(
        `Consolidation complete: scanned ${r.scanned} event(s) → ${r.candidates} candidate preference(s), ${r.questions} question(s).`,
      );
      console.log(r.candidates + r.questions > 0 ? 'Review them with: node src/cli.ts review' : 'Nothing new to review.');
      break;
    }
    case 'review': {
      const list = await api('/review');
      if (!list.length) {
        console.log('(review queue is empty — run: node src/cli.ts consolidate)');
        break;
      }
      for (const c of list) {
        const p = c.payload;
        if (p.type === 'question') {
          console.log(`#${p.candidate_id}  question: ${p.text}`);
          console.log(`    answer: node src/cli.ts answer ${p.candidate_id} "your answer"  |  reject ${p.candidate_id}`);
        } else {
          console.log(`#${p.candidate_id}  candidate (confidence ${p.confidence}): ${p.text}`);
          console.log(`    evidence: ${p.evidence}`);
          console.log(`    decide: node src/cli.ts accept ${p.candidate_id}  |  reject ${p.candidate_id}`);
        }
      }
      break;
    }
    case 'accept':
    case 'reject': {
      const id = Number(rest[0]);
      const r = await api('/review/decide', { id, decision: cmd === 'accept' ? 'accept' : 'reject' });
      if (!r.ok) { console.log(r.error ?? `No pending item #${id}.`); break; }
      console.log(cmd === 'accept' ? `Accepted — written to preferences.yaml as ${r.rule.id}.` : `Rejected #${id}.`);
      break;
    }
    case 'answer': {
      const id = Number(rest[0]);
      const answer = rest.slice(1).join(' ');
      if (!answer) { console.log('usage: node src/cli.ts answer <id> <your answer>'); break; }
      const r = await api('/review/decide', { id, decision: 'answer', answer });
      if (!r.ok) { console.log(r.error ?? `No pending question #${id}.`); break; }
      console.log(`Answered — learned as ${r.rule.id}: "${r.rule.text}"`);
      break;
    }
    case 'briefing': {
      const r = await api('/briefing', {});
      console.log(r.briefing.text);
      break;
    }
    case 'forget': {
      const r = await api('/preferences/forget', { id: rest[0] });
      console.log(r.ok ? `Forgotten ${rest[0]}.` : `No rule ${rest[0]}.`);
      break;
    }
    case 'suggestions': {
      const list = await api('/suggestions');
      if (!list.length) {
        console.log('(no pending suggestions — the watcher proposes actions when new files appear in the watched folder)');
        break;
      }
      for (const s of list) {
        console.log(`#${s.payload.suggestion_id}  ${s.payload.file}`);
        console.log(`    ${s.payload.proposal}`);
        console.log(`    decide: node src/cli.ts approve ${s.payload.suggestion_id}  |  dismiss ${s.payload.suggestion_id}`);
      }
      break;
    }
    case 'approve':
    case 'dismiss': {
      const id = Number(rest[0]);
      const r = await api('/suggestions/decide', { id, decision: cmd === 'approve' ? 'accept' : 'dismiss' });
      console.log(
        r.ok
          ? `Suggestion #${id} ${cmd === 'approve' ? 'accepted — counted as a proactive save' : 'dismissed'}.`
          : `No pending suggestion #${id}.`,
      );
      break;
    }
    default:
      console.log(USAGE);
  }
} catch (e: any) {
  console.error(`error: ${e.message}`);
  console.error('(hint: is the daemon running? start it with: node src/cli.ts daemon)');
  process.exit(1);
}
