// Every icon name used by the menu must exist in navIcons.jsx, so no menu entry shows up without an icon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV_GROUPS, NAV_ITEMS } from '../../shared/navigation.js';

const source = readFileSync(new URL('../src/navIcons.jsx', import.meta.url), 'utf8');
const defined = (name) => new RegExp(`\\b${name}:\\s*\\w+Icon\\b`).test(source);

test('every menu item has an icon', () => {
  for (const item of NAV_ITEMS) assert.ok(defined(item.icon), `${item.key}: no icon "${item.icon}" in navIcons.jsx`);
});

test('every menu group has an icon', () => {
  for (const group of NAV_GROUPS) assert.ok(defined(group.key), `group ${group.key}: no icon in navIcons.jsx`);
});

test('Shell opens every ready page', () => {
  const shell = readFileSync(new URL('../src/Shell.jsx', import.meta.url), 'utf8');
  const posViews = ['home', 'pos', 'orders', 'tables'];
  for (const item of NAV_ITEMS.filter((i) => i.status === 'ready' && !posViews.includes(i.key))) {
    assert.ok(shell.includes(`allowedPage('${item.key}')`), `${item.key} is marked ready but Shell.jsx does not open it`);
  }
});
