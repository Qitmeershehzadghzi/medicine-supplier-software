import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

test('workspace renders desktop and drawer navigation on home and a group screen', async () => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
    esbuild: { jsx: 'automatic' }
  });
  try {
    const { default: WorkspaceLayout } = await vite.ssrLoadModule('/src/components/WorkspaceLayout.jsx');
    const homeItem = { key: 'overview', label: 'Home', icon: () => null };
    const navGroups = [{ key: 'registration', label: 'Registration',
      items: [{ key: 'master_company', label: 'Companies' }] }];
    for (const active of ['overview', 'master_company']) {
      const html = renderToString(createElement(WorkspaceLayout,
        { navGroups, homeItem, active, onSelect() {} }, 'Workspace content'));
      assert.match(html, /workspace-sidebar/);
      assert.match(html, /workspace-drawer/);
      assert.match(html, /Registration/);
      assert.match(html, /Workspace content/);
    }
  } finally {
    await vite.close();
  }
});
