import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Most sections are static HTML, so React's hot reload has nothing to update in
// the browser and copy edits would not show. Reload the page instead (dev only).
const reloadOnComponentEdit = {
  name: 'reload-on-component-edit',
  apply: 'serve',
  handleHotUpdate({ file, server }) {
    if (file.endsWith('.jsx')) server.ws.send({ type: 'full-reload' });
  },
};

export default defineConfig({
  site: 'https://getraksha.online',
  integrations: [react()],
  // Emit privacy.html, not privacy/index.html, so existing URLs keep working.
  build: { format: 'file', inlineStylesheets: 'always' },
  vite: { plugins: [reloadOnComponentEdit] },
});
