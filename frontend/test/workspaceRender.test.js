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
    const { default: WorkspaceLayout, Navigation } = await vite.ssrLoadModule('/src/components/WorkspaceLayout.jsx');
    const homeItem = { key: 'overview', label: 'Home', icon: () => null };
    const navGroups = [{ key: 'registration', label: 'Registration',
      items: [{ key: 'master_company', label: 'Companies' }] }];
    for (const active of ['overview', 'master_company']) {
      const html = renderToString(createElement(WorkspaceLayout,
        { navGroups, homeItem, active, onSelect() {} }, 'Workspace content'));
      const topNavigation = renderToString(createElement(Navigation,
        { desktop: true, groups: navGroups, homeItem, active, onSelect() {} }));
      const drawer = html.match(/<dialog\b[^>]*class="workspace-drawer[^"]*"[^>]*>([\s\S]*?)<\/dialog>/)?.[1];
      assert.ok(topNavigation, 'desktop top navigation renders');
      assert.doesNotMatch(html, /workspace-sidebar/);
      assert.doesNotMatch(html, /workspace-topnav|workspace-mobile-nav/);
      assert.ok(drawer, 'mobile drawer renders');
      assert.match(topNavigation, /aria-expanded="false"[^>]*data-group="registration"/);
      assert.doesNotMatch(topNavigation, />Companies<\/span>/);
      assert.match(drawer, /Registration/);
      if (active === 'master_company') {
        assert.match(drawer, /aria-expanded="true"[^>]*data-group="registration"/);
        assert.match(drawer, /aria-current="page"[^>]*><span>Companies<\/span>/);
      } else {
        assert.match(drawer, /aria-expanded="false"[^>]*data-group="registration"/);
      }
      assert.match(html, /Workspace content/);
    }
    const { default: Operations } = await vite.ssrLoadModule('/src/components/Operations.jsx');
    const statement = renderToString(createElement(Operations,
      { mode: 'statements', companies: [], customers: [], medicines: [] }));
    assert.match(statement, /Party System/);
    assert.match(statement, /aria-label="Party statement date range"/);
    assert.match(statement, /<label>From<input[^>]*type="date"/);
    assert.match(statement, /<label>To<input[^>]*type="date"/);
    const customerReport = renderToString(createElement(Operations, {
      mode: 'statements', customerReport: true, companies: [], medicines: [],
      initialStore: 'store-1', customers: [{ _id: 'store-1', storeName: 'Test Pharmacy' }]
    }));
    assert.match(customerReport, /Customer Report/);
    assert.match(customerReport, /Customer report date range/);
    assert.match(customerReport, /Test Pharmacy/);
    assert.match(customerReport, /href="\/reports\/sales\?store=store-1"/);
    assert.doesNotMatch(customerReport, /Party type/);
  } finally {
    await vite.close();
  }
});
