# Raksha

**A guardian angel for your digital life — local-first, open-weight, and learning.**

Raksha is a personal agent that runs on *your* machine. It slowly learns your
preferences, proposes actions instead of taking them, and frees up the mental
bandwidth you would otherwise spend on random tasks. One brain — a local daemon
holding the model, the memory and the preferences — many bodies: CLI, menu bar,
desktop app.

> रक्षा — Sanskrit for *protection*. Part of [getraksha.online](https://getraksha.online).

## Status: early beta — we're looking for testers

Raksha is in **early beta on macOS** (Apple silicon, macOS 26+). Windows is
next, then iPhone & Android companions. We are opening beta access to a small
circle of testers — if you want in, join the waitlist at
[getraksha.online](https://getraksha.online) or open an issue here. Beta
testers shape what ships: every correction you give the agent is a bug report
for the learning loop.

## What it does today

- **Chat** with your standing preferences woven in automatically
- **Learn from corrections** — tell it once; the rule lands in
  `preferences.yaml`, git-versioned and stamped with when and why it learned it
- **Nightly reflection** — the daemon distills the day's events into candidate
  preferences (with evidence and confidence) and clarifying questions
- **A human review queue** — nothing is learned in secret; you keep or discard
  every candidate, and answer its questions
- **Morning briefing** — written by the model from your own memory and metrics
- **Folder watcher** — new files become proposals; you approve or dismiss.
  The agent proposes, the human disposes
- **Forget** — delete a line from `preferences.yaml` and it forgets
- **Metrics from your own event log** — acceptance rate, proactive saves,
  corrections. Computed from SQLite, never invented

## Quickstart

Requirements: **Node.js 24+**. For real model replies, any local
OpenAI-compatible model server; without one, the built-in stub provider still
demonstrates the full learning loop.

```sh
npm install
npm test                  # run the test suite
npm run daemon            # terminal 1 — daemon on http://127.0.0.1:8787
node src/cli.ts chat "hello"
node src/cli.ts correct "always end replies with buddy"
node src/cli.ts consolidate   # run the nightly reflection now
node src/cli.ts review        # see what it wants to learn
```

Desktop app: `npm run app:dev` (Tauri — needs Rust and, on macOS, Xcode
Command Line Tools). Menu bar app: `./menu-bar/build.sh`.

To use a real model, point the gateway at any OpenAI-compatible local server:

```sh
RAKSHA_MODEL_PROVIDER=local \
RAKSHA_MODEL_URL=http://127.0.0.1:8000/v1 \
RAKSHA_MODEL_NAME=your-model \
npm run daemon
```

## How it learns (the short version)

1. Everything is logged to a local SQLite event log.
2. Nightly — and on demand — the model distills recent events into
   **candidate preferences** with evidence and confidence, plus clarifying
   questions where things conflict.
3. Candidates wait in a **human review queue**. Accept → written to
   `preferences.yaml` with provenance. Answer a question → it becomes a
   preference. Reject → forgotten.
4. Core preferences are injected into every conversation. Delete a rule and
   the agent forgets it.

Local-first means local-first: no telemetry, no cloud copy of your
preferences or logs.

## Contributing

Pull requests are welcome. Good first areas:

- **The daemon** (`src/`, TypeScript) — event log, consolidation, briefing,
  watchers. Run `npm test` before opening a PR.
- **The desktop app** (`frontend/` vanilla JS + `src-tauri/`) — please keep
  the design language in `frontend/style.css`.
- **The menu bar app** (`menu-bar/`, native Swift).
- **New proactive surfaces** — watchers, briefings, reminders.
- **Tests** — always welcome.

Two principles to preserve: *the agent proposes, the human disposes* (nothing
executes without approval), and *local-first* (no telemetry, no cloud copy of
user data).

## Roadmap

- **Now** — macOS beta: daemon, CLI, menu bar, desktop app, nightly
  reflection, morning briefing, folder watcher
- **Next** — Windows build; preference sync between machines
- **Later** — iPhone & Android companions (capture and approve on the go)
- **Research** — continual learning (eval-gated adapters with rollback),
  efficiency, and model compression so the angel can run on smaller hardware

## License

[Apache License 2.0](LICENSE) — Copyright 2026 Basil Labib (Raksha).

Build on it freely, including commercially, provided you keep the attribution
notices. Raksha retains copyright in its own code and may offer separate
commercial licenses alongside this one.

## Privacy

The agent runs locally and sets no cookies; your preferences, logs and
conversations never leave your machine. The website's privacy policy is at
[getraksha.online/privacy.html](https://getraksha.online/privacy.html).

## The website

The source for getraksha.online lives in [`site/`](site/): an
[Astro](https://astro.build) site with a few React components, built to static
files. Run it with `cd site && npm install && npm run dev`. Netlify builds and
publishes it per `site/netlify.toml`. The site shares this repo's design
language and links back to this repository from its Terms page.
