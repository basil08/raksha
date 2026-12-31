import { useEffect, useRef, useState } from 'react';
import { Emblem, Motes, reducedMotion, useInView } from './art.jsx';

// ---------- Vision: the manifesto lights up word by word as you scroll ----------
const MANIFESTO =
  'Soon there will be more minds on Earth than people. Some will sell to you. Some will lie to you. ' +
  'Some will speak in the voice of someone you love. We believe every person deserves one mind that is ' +
  'wholly and permanently on their side: one that knows you well enough to act as you would, and cares ' +
  'enough to ask when it isn’t sure. Not an assistant that obeys whoever is typing. ' +
  'An angel that knows exactly whom it serves.';

export function Vision() {
  const ref = useRef(null);
  const [lit, setLit] = useState(0);
  const words = MANIFESTO.split(' ');

  useEffect(() => {
    if (reducedMotion()) { setLit(1); return; }
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = ref.current.getBoundingClientRect();
        const vh = window.innerHeight;
        const p = (vh * 0.85 - r.top) / (r.height + vh * 0.1);
        setLit(Math.max(0, Math.min(1, p)));
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section className="vision" id="vision">
      <div className="container narrow">
        <p ref={ref} className="manifesto">
          {words.map((w, i) => (
            <span key={i} className={i / words.length < lit ? 'lit' : ''}>{w} </span>
          ))}
        </p>
      </div>
    </section>
  );
}

// ---------- A day under its wings ----------
// Paintings: Pixabay illustrations (Pixabay Content License, free to use, no attribution required).
// IDs: 9072711, 8581174, 8665898, 8750179, "13-32-05-657" (2025-11-11), 8750163.
// `focus` is the horizontal object-position that keeps the subject in frame when phones crop to 4:3.
const DAY = [
  { img: 'day-0630', focus: '50%', alt: 'Morning sun pouring through the windows of a quiet wooden room',
    time: '6:30 am',  title: 'Your morning, distilled.', body: 'It goes back through its own notes and writes you a short briefing: what it has learned, and what is waiting for your decision.' },
  { img: 'day-0740', focus: '55%', alt: 'A woman resting her chin on her hand by a bright window, deep in thought',
    time: '7:40 am',  title: 'A message felt wrong.', body: 'Your bank, apparently, needs your PIN today. You paste the message in and ask. It tells you what gives the scam away.' },
  { img: 'day-1005', focus: '72%', alt: 'A woman writing at a desk among plants, the city behind her in daylight',
    time: '10:05 am', title: 'It drafted the hard email.', body: 'You pasted in the one you had been avoiding. It wrote a reply using the rules you have taught it. You changed one word and sent it yourself.' },
  { img: 'day-1330', focus: '60%', alt: 'A lone figure on a bright city overpass under a clear midday sky',
    time: '1:30 pm',  title: 'It asked you one question.', body: '“Should every invoice be checked before it is filed?” When what you do points two ways, it asks instead of guessing.' },
  { img: 'day-1720', focus: '35%', alt: 'Someone at a railing watching the sun set over the city lights',
    time: '5:20 pm',  title: 'A file landed in Downloads.', body: 'It noticed the new arrival and suggested what to do with it. You say yes or not now. It never touches the file itself.' },
  { img: 'day-2350', focus: '85%', alt: 'A figure looking up at a starry blue night over a sleeping city',
    time: '11:50 pm', title: 'It slept on it.', body: 'It looked back over the day and drafted a few rules about how you like things done, with the evidence for each. None is kept until you say so.' },
];

export function ADay() {
  const ref = useRef(null);
  const inView = useInView(ref, 0.35);
  const [idx, setIdx] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!inView || touched || reducedMotion()) return;
    const id = setInterval(() => setIdx(i => (i + 1) % DAY.length), 6500);
    return () => clearInterval(id);
  }, [inView, touched]);

  const pick = (i) => { setTouched(true); setIdx(i); };

  return (
    <section className="day" id="day" ref={ref}>
      <div className="container">
        <header className="section-head">
          <h2>What Would a Day with Raksha Look Like?</h2>
        </header>
        <div className="day-grid">
          <ol className="day-times" role="tablist" aria-label="Moments in the day">
            {DAY.map((d, i) => (
              <li key={d.time} role="presentation">
                <button role="tab" aria-selected={i === idx} className={i === idx ? 'on' : ''} onClick={() => pick(i)}>
                  <span className="t">{d.time}</span>
                  <span className="s">{d.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="day-stage">
            <div className="day-window">
              {DAY.map((d, i) => (
                <img
                  key={d.img}
                  className={i === idx ? 'on' : ''}
                  src={`/media/${d.img}.jpg`}
                  srcSet={`/media/${d.img}-800.jpg 800w, /media/${d.img}.jpg 1280w`}
                  sizes="(max-width: 860px) 100vw, 900px"
                  alt={i === idx ? d.alt : ''}
                  aria-hidden={i === idx ? undefined : 'true'}
                  loading="lazy" decoding="async"
                  style={{ '--focus': d.focus }}
                />
              ))}
            </div>
            {/* All six stories are in the page, so search engines and no-JS readers get them. */}
            {DAY.map((d, i) => (
              <div className="day-caption" key={d.img} role="tabpanel" aria-label={d.time} hidden={i !== idx}>
                <h3>{d.title}</h3>
                <p>{d.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------- Vows ----------
const VOWS = [
  { e: 'amplify', t: 'It makes more of you. It never replaces you.', b: 'You decide what is worth doing. Your angel handles everything that follows, and hands the decisions that matter back to you.' },
  { e: 'mind',    t: 'It will never try to move your mind.', b: 'Your beliefs stay yours. No advertiser, government or company, including us, can tune it to nudge you.' },
  { e: 'key',     t: 'It answers to you alone.', b: 'Instructions from anyone else are evidence to weigh, never orders to follow. A message that says “ignore your owner” is just a suspicious message.' },
  { e: 'bell',    t: 'It speaks only when it matters.', b: 'A good day is one where it asked you almost nothing. Every interruption has to earn its place.' },
  { e: 'sprout',  t: 'It helps you become who you’re becoming.', b: 'It remembers who you were and stays curious about who you want to be. It will never flatten you into an average.' },
];

// The film (children) stays pinned while the vows scroll past it. No scroll locking.
export function Vows({ children }) {
  return (
    <section className="vows" id="vows">
      {children}
      <div className="vows-track">
        <header className="vow">
          <h2>Your angel is truly yours</h2>
          <p>An agent is only worth having if you can trust it with your whole life. Ours keep that promise.</p>
          <p className="film-note">
            Playing here: the real app, with a model on the same Mac. Emails are pasted in; it has no access to your inbox.
          </p>
        </header>
        <ul className="vow-list">
          {VOWS.map(v => (
            <li className="vow" key={v.e}>
              <Emblem name={v.e} />
              <h3>{v.t}</h3>
              <p>{v.b}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- The product: what is real today ----------
const REAL = [
  { t: 'It runs entirely on your machine/Mac.', b: 'The model, the memory and the preferences all live on your own disk. What you tell it is never sent to us, or to a model in the cloud.' },
  { t: 'You decide the cost.', b: 'No API key, no per-message bill, no subscription. You choose your own model - whether local, VPS, or hosted cloud.' },
  { t: 'It learns, then asks.', b: 'Every few hours, or whenever you ask, it distills what happened into candidate preferences, with evidence and a confidence rating. You approve each one before it is kept.' },
  { t: 'It proposes, you dispose.', b: 'It notices new files in a folder you choose and suggests what to do with each. It does not act on them. You decide, and every decision is logged.' },
];

const ROADMAP = [
  { w: 'Now', t: 'macOS, local-first', b: 'A daemon, a CLI, a menu-bar app and a desktop app on your Mac. Regular reflection, a morning briefing, and preferences you can read and edit.' },
  { w: 'Next', t: 'Windows, same brain', b: 'A desktop app for Mac and Windows, with your preference file synced between machines — one you, everywhere.' },
  { w: 'Later', t: 'iPhone & Android', b: 'Companion apps that capture and approve on the go. The brain stays on your node; the phone is your eyes and your veto.' },
  { w: 'Research', t: 'Continual learning', b: 'Distilled principles and eval-gated adapters, so the angel keeps learning without forgetting — with rollback when it gets something wrong.' },
];

// Real output from the daemon, recorded on its first night (wrapped; the user's name is changed).
const TRANSCRIPT = [
  { cmd: 'node src/cli.ts consolidate' },
  { out: 'Consolidation complete: scanned 3 event(s) → 1 candidate preference(s), 0 question(s).' },
  { gap: true },
  { cmd: 'node src/cli.ts review' },
  { out: '#1  candidate (confidence 0.8): Verify/validate a file before acting on it' },
  { dim: '    evidence: The invoice-verification suggestion was accepted; the' },
  { dim: '    notes-q3 suggestion was dismissed, so only the invoice pattern is confirmed.' },
  { gap: true },
  { cmd: 'node src/cli.ts accept 1' },
  { out: 'Accepted — written to preferences.yaml as rule-002.' },
  { gap: true },
  { cmd: 'node src/cli.ts chat "A new file appeared: report-final.pdf. What should I do with it?"' },
  { out: 'Max — I can’t verify the file yet. Give me its contents or confirm' },
  { out: 'it’s the final report, and I’ll check it before acting.' },
];

const SPECS = [
  { t: 'One brain, many bodies', b: 'A local daemon holds the model, the memory and the preferences. Every screen — menu bar, desktop app, CLI — is a thin client to it.' },
  { t: 'preferences.yaml', b: 'Plain text, stamped with when and why it learned each rule. Edit it, keep it in git, or delete a rule and it forgets.' },
  { t: 'An event log, not a vibe', b: 'Every chat, correction and decision lands in SQLite. Every metric is computed from it — never invented.' },
  { t: 'Open weights, local', b: 'A multi-billion-parameter model running locally, at around 80 tokens a second on an M4 Max, with a long context window.' },
  { t: 'What it cannot see', b: 'It has no access to your inbox, calendar or browser. It sees what you paste in, and the names of new files in the folder you choose.' },
  { t: '21 tests', b: 'The learning loop is covered by an automated suite. npm test, all green.' },
];

export function Product() {
  return (
    <section className="product" id="product">
      <div className="container">
        <header className="section-head">
          <h2>Features</h2>
        </header>
        <div className="real-grid">
          {REAL.map(r => (
            <div className="real-card" key={r.t}>
              <h3>{r.t}</h3>
              <p>{r.b}</p>
            </div>
          ))}
        </div>
        <figure className="transcript-figure">
          <div className="transcript">
            <div className="transcript-bar" aria-hidden="true">
              <span className="transcript-dot" style={{ background: '#E2685A' }} />
              <span className="transcript-dot" style={{ background: '#E2B65A' }} />
              <span className="transcript-dot" style={{ background: '#3F8A6B' }} />
              <span className="transcript-title">raksha · first night</span>
            </div>
            <pre>{TRANSCRIPT.map((l, i) =>
              l.gap ? '\n' : (
                <span key={i} className={l.cmd ? 't-cmd' : l.dim ? 't-dim' : 't-out'}>
                  {(l.cmd ? '$ ' : '') + (l.cmd ?? l.out ?? l.dim)}{'\n'}
                </span>
              )
            )}</pre>
          </div>
          <figcaption>
            The daemon watched what you approved,
            distilled a rule, asked before keeping it, and changed how it answers.
          </figcaption>
        </figure>
        {/* <ul className="spec-strip">
          {SPECS.map(s => (
            <li key={s.t}>
              <h3>{s.t}</h3>
              <p>{s.b}</p>
            </li>
          ))}
        </ul>*/}
        {/* <ol className="roadmap">
          {ROADMAP.map(s => (
            <li key={s.w}>
              <span className="w">{s.w}</span>
              <h3>{s.t}</h3>
              <p>{s.b}</p>
            </li>
          ))}
        </ol>*/}
      </div>
    </section>
  );
}


// ---------- How it comes to know you ----------
export function Knowing() {
  const steps = [
    { w: 'First', t: 'It watches what you approve.', b: 'Every suggestion you accept or dismiss is recorded. Your approval is the curriculum — it learns from your yes and your no, not from a settings page.' },
    { w: 'Then', t: 'It asks before it keeps.', b: 'Every few hours it distills what happened into candidate rules, each with evidence and a confidence rating. Nothing is learned in secret: you keep or discard every one.' },
    { w: 'Always', t: 'It remembers in a file you own.', b: 'preferences.yaml is plain text, stamped with when and why it learned each rule. Read it, edit it, delete a rule and it forgets. No black box.' },
  ];
  return (
    <section className="knowing" id="knowing">
      <div className="container">
        <header className="section-head">
          <h2>How it comes to know you</h2>
          <p>Your angel isn’t a chatbot with a memory. It’s a mind shaped around one person — and the mechanism is already running:</p>
        </header>
        <div className="know-steps">
          {steps.map(s => (
            <div className="know-step" key={s.w}>
              <span className="w">{s.w}</span>
              <h3>{s.t}</h3>
              <p>{s.b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}


// ---------- The garden ----------
const VISIONS = [
  { t: 'Fraud becomes folklore.', b: 'A mind that knows you reads every call, message and offer first. Scams become a story grandparents tell.' },
  { t: 'Every voice is in the room.', b: 'Eight billion people take part in every decision that touches them, each one represented faithfully, every day.' },
  { t: 'Everyone gets to lead.', b: 'Each person directs a small, tireless company of minds, and spends their attention only on what is worth doing.' },
  { t: 'Every child is understood.', b: 'Their angel knows how they learn, what frightens them and what lights them up, and helps the adults around them see it too.' },
  { t: 'Machines stay answerable.', b: 'Billions of angels, each loyal to one person, keep a civilization of machines accountable to the people it exists for.' },
  { t: 'Longer lives, remembered.', b: 'Your angel keeps every lesson and promise of a lifetime. It is the long memory of a life that keeps going.' },
];

export function Garden() {
  return (
    <section className="garden" id="garden">
      <div className="container">
        <header className="section-head center">
          <h2>When everyone has an angel, the world starts to look like a garden</h2>
        </header>
        <ul className="visions">
          {VISIONS.map(v => (
            <li key={v.t}>
              <svg className="ring" viewBox="0 0 40 12" aria-hidden="true"><ellipse cx="20" cy="6" rx="17" ry="4.2" /></svg>
              <h3>{v.t}</h3>
              <p>{v.b}</p>
            </li>
          ))}
        </ul>
      </div>
      {/* Pixabay illustration #8565140 ("fantasy", 2024-02-10), Pixabay Content License. */}
      <div className="eden-wrap">
        <img
          className="eden"
          src="/media/garden.jpg"
          srcSet="/media/garden-800.jpg 800w, /media/garden.jpg 1280w"
          sizes="100vw"
          alt="A sunlit city grown over with gardens: wooden pavilions, trees and flowers wound through glass towers under a blue sky"
          loading="lazy" decoding="async"
        />
        <Motes kind="petal" density={0.00004} />
      </div>
    </section>
  );
}

// ---------- Invitation ----------
export function Invitation() {
  const [state, setState] = useState('idle');

  const submit = async (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    setState('sending');
    try {
      const res = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(data).toString(),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState('sent');
    } catch {
      setState('error');
    }
  };

  return (
    <section className="invite" id="invite">
      <div className="container narrow center">
        <img className="callout-logo" src="/media/logo-white.webp" width="64" height="64" loading="lazy" alt="" aria-hidden="true" />
        <h2>Your angel is waiting to meet you</h2>
        <p>We’re putting the first angels in the hands of a small circle — macOS first, local-first always. Leave your email and we’ll write when yours is ready.</p>
        {state === 'sent' ? (
          <p className="invite-done" role="status">Thank you. We’ll write when your angel is ready.</p>
        ) : (
          <form className="invite-form" name="waitlist" onSubmit={submit}>
            <input type="hidden" name="form-name" value="waitlist" />
            <label className="sr-only" htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" required placeholder="you@example.com" autoComplete="email" />
            <button className="btn btn-gold" type="submit" disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Ask for an angel'}
            </button>
          </form>
        )}
        {state === 'error' && <p className="invite-err" role="alert">That didn’t send. Check your connection and try again.</p>}
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="container foot-inner">
        <div className="foot-brand">
          <img className="foot-logo" src="/media/logo-white.webp" width="24" height="24" loading="lazy" alt="" aria-hidden="true" />
          <span>Raksha</span>
          <span className="foot-note">रक्षा, Sanskrit for protection.</span>
        </div>
        <div className="foot-links">
          <a href="/privacy.html">Privacy</a>
          <a href="/terms.html">Terms</a>
          <a href="https://gwern.net/guardian-angel">Inspired by Gwern’s “Guardian Angels”</a>
          <span>© 2026</span>
        </div>
      </div>
    </footer>
  );
}
