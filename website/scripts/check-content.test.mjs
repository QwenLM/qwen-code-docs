import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkContentFile } from './check-content.mjs';

test('a navigation-only PR is checked even without an English page', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-nav-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'de'));
  const meta = path.join(dir, 'de/_meta.ts');
  const orchestrator = fileURLToPath(
    new URL('../../translator/orchestrator/orchestrator.mjs', import.meta.url),
  );
  const check = (source) => {
    fs.writeFileSync(meta, source);
    return spawnSync(
      process.execPath,
      [orchestrator, 'check', '--files', '-', '--content-dir', dir],
      { input: 'website/content/de/_meta.ts\0', encoding: 'utf8' },
    );
  };
  const valid = check(
    "export default { guide: { title: 'Handbuch', theme: { sidebar: false } } };",
  );
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /1 file\(s\) checked/);
  const invalid = check("const title = 'Handbuch'; export default { guide: title };");
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /default navigation object/);
  fs.writeFileSync(meta, "export default { guide: String('Handbuch') };");
  assert.throws(() => checkContentFile(meta), /literal data/);
});

test('MDX permits site components and code examples but rejects dynamic content', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-mdx-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const page = path.join(dir, 'index.mdx');
  const check = (source) => {
    fs.writeFileSync(page, source);
    checkContentFile(page);
  };
  check(
    "import { Callout } from 'nextra/components'\n\n<Callout>Example</Callout>\n\n~~~js\n{String(1)}\n~~~",
  );
  assert.throws(() => check('Title {String(1)}'), /literal data/);
  assert.throws(() => check('<video style={{ width: String(1) }} />'), /literal data/);
  assert.throws(() => check("import { Callout } from './custom'"), /component import/);
  assert.throws(() => check('export const showcaseItems = [...items]'), /literal data/);
});
