import { watch, statSync, type FSWatcher } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Folder watcher — the first proactive surface.
 *
 * Watches a directory (default ~/Downloads); every new file becomes a
 * "suggestion" that the daemon turns into a proposed action via the model.
 * The agent only ever PROPOSES; a human approves or dismisses
 * (Raksha principle: agent proposes, human disposes — execution of actions
 * comes later, gated by AGP).
 *
 * Env:
 *   RAKSHA_WATCH=off      disable the watcher (default: on)
 *   RAKSHA_WATCH_DIR=...  directory to watch (default: ~/Downloads)
 */
export function startWatcher(onFile: (filePath: string) => void): FSWatcher | null {
  if ((process.env.RAKSHA_WATCH ?? 'on') === 'off') return null;
  const dir = process.env.RAKSHA_WATCH_DIR ?? join(homedir(), 'Downloads');
  const pending = new Map<string, NodeJS.Timeout>();

  let watcher: FSWatcher;
  try {
    watcher = watch(dir, { persistent: true }, (event, filename) => {
      if (event !== 'rename' || !filename) return;
      const name = filename.toString();
      if (name.startsWith('.')) return; // .DS_Store and dotfiles
      const path = join(dir, name);
      // debounce: create/copy flows fire several events per file
      const existing = pending.get(path);
      if (existing) clearTimeout(existing);
      pending.set(
        path,
        setTimeout(() => {
          pending.delete(path);
          try {
            if (!statSync(path).isFile()) return; // ignore directories
          } catch {
            return; // file vanished before the debounce elapsed
          }
          onFile(path);
        }, 2000),
      );
    });
  } catch (e: any) {
    console.error(`watcher: cannot watch ${dir}: ${e.message}`);
    return null;
  }
  console.log(`watcher: watching ${dir} (RAKSHA_WATCH=off to disable, RAKSHA_WATCH_DIR to change)`);
  return watcher;
}
