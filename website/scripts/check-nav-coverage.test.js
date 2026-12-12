import { deepStrictEqual } from 'node:assert';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  DEFAULT_CONTENT_ROOT,
  findUnlistedEntries,
} from './check-nav-coverage.mjs';

function fixture(tree) {
  const root = mkdtempSync(path.join(tmpdir(), 'nav-coverage-'));
  for (const [relative, contents] of Object.entries(tree)) {
    const full = path.join(root, relative);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, contents);
  }
  return root;
}

test('every page and section is listed in the sidebar', () => {
  // The real guard. Content synced from upstream without a nav entry renders
  // with a filename-derived title after the curated ones — which is how
  // `developers/daemon` sat at the bottom of the Developer Guide for three
  // months, and `users/qwen-serve` with it. Add the entry to the matching
  // `_meta.ts`.
  deepStrictEqual(findUnlistedEntries(DEFAULT_CONTENT_ROOT), []);
});

test('decodes escaped checkout paths for the default content root', async () => {
  const source = readFileSync(
    new URL('./check-nav-coverage.mjs', import.meta.url),
    'utf8',
  );
  const root = fixture({
    'checkout with spaces/scripts/check-nav-coverage.mjs': source,
  });
  const modulePath = path.join(
    root,
    'checkout with spaces/scripts/check-nav-coverage.mjs',
  );
  const copiedModule = await import(pathToFileURL(modulePath).href);
  deepStrictEqual(copiedModule.DEFAULT_CONTENT_ROOT.includes('%20'), false);
});

test('reports a page its directory _meta.ts omits', () => {
  const root = fixture({
    '_meta.ts': "export default {\n  overview: 'Overview',\n};",
    'overview.md': '# Overview',
    'qwen-serve.md': '# Daemon mode',
  });
  deepStrictEqual(findUnlistedEntries(root), ['qwen-serve']);
});

test('exempts index pages, which the directory entry resolves', () => {
  const root = fixture({
    '_meta.ts': "export default {\n  daemon: 'Daemon',\n};",
    'daemon/_meta.ts': 'export default {};',
    'daemon/index.md': '# Daemon',
  });
  deepStrictEqual(findUnlistedEntries(root), []);
});

test('reports a directory its parent _meta.ts omits', () => {
  const root = fixture({
    '_meta.ts': "export default {\n  users: 'Users',\n};",
    'users/index.md': '# Users',
    'developers/index.md': '# Developers',
  });
  deepStrictEqual(findUnlistedEntries(root), ['developers']);
});

test('reports nested directories by their path', () => {
  const root = fixture({
    '_meta.ts': "export default {\n  developers: 'Developers',\n};",
    'developers/_meta.ts': "export default {\n  tools: 'Tools',\n};",
    'developers/tools/index.md': '# Tools',
    'developers/daemon/00-index.md': '# Daemon',
  });
  deepStrictEqual(findUnlistedEntries(root), ['developers/daemon']);
});

test('skips levels that have no _meta.ts, since nothing can drift there', () => {
  const root = fixture({
    'developers/daemon/00-index.md': '# Daemon',
  });
  deepStrictEqual(findUnlistedEntries(root), []);
});

test('only directories with a page anywhere below them need a sidebar entry', () => {
  const root = fixture({
    '_meta.ts': 'export default {};',
    'images/logo.png': '',
    'assets/style.css': '',
    'benchmarks/grep-engine-comparison/report.html': '',
    'benchmarks/grep-engine-comparison/results.json': '{}',
    'guides/getting-started/index.mdx': '# Getting started',
  });
  deepStrictEqual(findUnlistedEntries(root), ['guides']);
});

test('accepts quoted keys, which hyphenated directory names require', () => {
  const root = fixture({
    '_meta.ts': "export default {\n  'daemon-ui': 'Daemon UI',\n};",
    'daemon-ui/index.md': '# Daemon UI',
  });
  deepStrictEqual(findUnlistedEntries(root), []);
});
