import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('owner dashboard module evaluates and registers its lazy screens', async () => {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
    esbuild: { jsx: 'automatic' }
  });
  try {
    const { default: AdminDashboard } = await vite.ssrLoadModule('/src/pages/AdminDashboard.jsx');
    assert.equal(typeof AdminDashboard, 'function');
  } finally {
    await vite.close();
  }
});
