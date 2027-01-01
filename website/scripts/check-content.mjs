import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProcessor } from '@mdx-js/mdx';
import { parse } from 'acorn';
import frontmatter from 'remark-frontmatter';
import gfm from 'remark-gfm';
import math from 'remark-math';

// Parse the same syntax as Nextra without importing or evaluating content.
const mdx = createProcessor({ format: 'mdx', remarkPlugins: [frontmatter, gfm, math] });
const components = new Map([
  ['BlogHome', '@/components/blog-home'],
  ['BlogPostHeader', '@/components/blog-post-header'],
  ['BlogCategoryList', '@/components/blog-category-list'],
  ['VideoShowcaseIndex', '@/components/video-showcase-index'],
  ['Callout', 'nextra/components'],
]);
const tags = new Set(['video', 'source', 'img', 'style', 'div']);
const showcaseData = new Set(['showcaseItems', 'learningPaths']);

function data(node) {
  if (node.type === 'Literal' && !node.regex && !node.bigint) return node.value;
  if (node.type === 'TemplateLiteral' && !node.expressions.length)
    return node.quasis[0].value.cooked;
  if (node.type === 'ArrayExpression') return node.elements.map(data);
  if (node.type === 'ObjectExpression') {
    return Object.fromEntries(
      node.properties.map((p) => {
        assert(
          p.type === 'Property' &&
            p.kind === 'init' &&
            !p.computed &&
            !p.method &&
            !p.shorthand,
          'Expected a static property',
        );
        const key = p.key.name ?? p.key.value;
        assert(key !== '__proto__', 'Invalid property name');
        return [key, data(p.value)];
      }),
    );
  }
  throw new Error('Expected literal data, found ' + node.type);
}

export function readNavigation(file) {
  const { body } = parse(fs.readFileSync(file, 'utf8'), {
    sourceType: 'module',
    ecmaVersion: 'latest',
  });
  assert(
    body.length === 1 &&
      body[0].type === 'ExportDefaultDeclaration' &&
      body[0].declaration.type === 'ObjectExpression',
    'Expected only a default navigation object',
  );
  return data(body[0].declaration);
}

function checkStatement(statement) {
  if (statement.type === 'ImportDeclaration') {
    assert(statement.specifiers.length, 'Side-effect imports are not allowed');
    for (const spec of statement.specifiers) {
      assert(
        spec.type === 'ImportSpecifier' &&
          spec.imported.name === spec.local.name &&
          components.get(spec.local.name) === statement.source.value,
        'Unsupported component import',
      );
    }
    return;
  }
  const decl = statement.declaration;
  assert(
    statement.type === 'ExportNamedDeclaration' && decl?.kind === 'const',
    'Only static showcase exports are allowed',
  );
  for (const { id, init } of decl.declarations) {
    assert(showcaseData.has(id.name), 'Unknown showcase export');
    data(init);
  }
}

function checkNode(node) {
  if (node.type === 'mdxjsEsm') {
    node.data.estree.body.forEach(checkStatement);
  } else if (node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression') {
    // Comments have no statements. Static CSS strings occur in blog posts.
    for (const statement of node.data.estree.body) data(statement.expression);
  } else if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    assert(
      tags.has(node.name) || components.has(node.name),
      'Unsupported MDX element: ' + node.name,
    );
    for (const attr of node.attributes) {
      assert(
        attr.type === 'mdxJsxAttribute' &&
          !/^on[A-Z]|^dangerouslySetInnerHTML$/.test(attr.name),
        'Unsupported MDX attribute',
      );
      if (attr.value === null || typeof attr.value === 'string') continue;
      const [statement] = attr.value.data.estree.body;
      const expr = statement.expression;
      if (
        node.name === 'VideoShowcaseIndex' &&
        expr.type === 'Identifier' &&
        showcaseData.has(expr.name)
      )
        continue;
      data(expr);
    }
  }
  node.children?.forEach(checkNode);
}

export function checkContentFile(file) {
  try {
    assert(fs.lstatSync(file).isFile(), 'Expected a regular file');
    if (path.basename(file) === '_meta.ts') readNavigation(file);
    else if (file.endsWith('.mdx')) checkNode(mdx.parse(fs.readFileSync(file, 'utf8')));
    else
      assert(
        /\.(md|png|jpe?g|gif|webp|svg|json|sql|java|html|sh|txt|pdf|mp4|webm)$/i.test(file) &&
          !/^_meta\./i.test(path.basename(file)),
        'Unsupported content file',
      );
  } catch (error) {
    throw new Error(file + ': ' + error.message, { cause: error });
  }
}

function checkTree(dir) {
  assert(fs.lstatSync(dir).isDirectory(), 'Expected a content directory: ' + dir);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) checkTree(file);
    else checkContentFile(file);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  checkTree(fileURLToPath(new URL('../content', import.meta.url)));
}
