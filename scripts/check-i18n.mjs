// npm run check:i18n — checks the 中／EN interface text (src/i18n.js, src/i18n/en.js):
//   1. every t('…') key in src has an English entry in src/i18n/en.js
//   2. Chinese text in src that is not inside t('…') (may be fine, e.g. a default nickname; review the list)
//   3. a local variable named t that hides the t() import (then t('…') is not a function, or not the translation)
//   4. English entries no t('…') call uses any more (safe to delete)
// Exit code 1 when 1 or 3 finds something. Comments are not checked.

import { parseAst } from 'rolldown/parseAst';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const EN = (await import(pathToFileURL(path.join(src, 'i18n', 'en.js')).href)).default;
const has = (k) => Object.prototype.hasOwnProperty.call(EN, k);
const CJK = /[　-〿㐀-鿿＀-￯]/;

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js') && !p.endsWith(path.join('i18n', 'en.js'))) files.push(p);
  }
})(src);

function names(p, out = []) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => names(q.type === 'RestElement' ? q.argument : q.value, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach((e) => names(e, out));
  else if (p.type === 'RestElement') names(p.argument, out);
  else if (p.type === 'AssignmentPattern') names(p.left, out);
  return out;
}
function declared(stmts) {
  const out = [];
  for (const s of stmts) {
    if (s.type === 'VariableDeclaration') s.declarations.forEach((d) => names(d.id, out));
    else if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id) out.push(s.id.name);
    else if (s.type === 'ExportNamedDeclaration' && s.declaration) out.push(...declared([s.declaration]));
  }
  return out;
}

const missing = [];
const loose = [];
const shadowed = [];
const used = new Set();

for (const file of files) {
  const code = fs.readFileSync(file, 'utf8');
  const rel = path.relative(root, file).split(path.sep).join('/');
  const usesT = /import \{[^}]*\bt\b[^}]*\} from '[./]*i18n\.js'/.test(code);
  const lineOf = (pos) => code.slice(0, pos).split('\n').length;
  const ast = parseAst(code);
  const keyNodes = new Set();
  const visit = (node, scopes) => {
    if (!node || typeof node.type !== 'string') return;
    let inner = scopes;
    const push = (n) => (inner = n.length ? [...inner, new Set(n)] : inner);
    if (/Function/.test(node.type)) push([...node.params.flatMap((p) => names(p)), ...(node.type === 'FunctionExpression' && node.id ? [node.id.name] : [])]);
    else if (node.type === 'BlockStatement' || node.type === 'StaticBlock') push(declared(node.body));
    else if (/^For(Of|In)?Statement$/.test(node.type)) {
      const init = node.init || node.left;
      if (init && init.type === 'VariableDeclaration') push(declared([init]));
    } else if (node.type === 'CatchClause' && node.param) push(names(node.param));
    else if (node.type === 'SwitchStatement') push(declared(node.cases.flatMap((c) => c.consequent)));

    if (usesT && node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 't') {
      if (inner.some((s) => s.has('t'))) shadowed.push(`${rel}:${lineOf(node.start)}`);
      else {
        const a = node.arguments[0];
        if (a && a.type === 'Literal' && typeof a.value === 'string') {
          keyNodes.add(a);
          used.add(a.value);
          if (!has(a.value)) missing.push(`${rel}:${lineOf(a.start)}  ${JSON.stringify(a.value)}`);
        }
      }
    }
    if (node.type === 'Literal' && typeof node.value === 'string' && CJK.test(node.value) && !keyNodes.has(node)) loose.push(`${rel}:${lineOf(node.start)}  ${JSON.stringify(node.value).slice(0, 70)}`);
    if (node.type === 'TemplateElement' && CJK.test(node.value.cooked || '')) loose.push(`${rel}:${lineOf(node.start)}  \`${(node.value.cooked || '').slice(0, 70)}\``);
    // visit the call's arguments after the callee check so a t('…') key is known before its Literal is seen
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach((c) => c && typeof c === 'object' && visit(c, inner));
      else if (v && typeof v === 'object') visit(v, inner);
    }
  };
  visit(ast, []);
}

const unused = Object.keys(EN).filter((k) => !used.has(k));
const show = (title, list) => list.length && console.log(`\n${title} (${list.length})\n  ${list.join('\n  ')}`);
show('t() keys with no English in src/i18n/en.js', missing);
show('a local t hides the t() import', shadowed);
show('Chinese text not inside t() — check each one', loose);
show('English entries no t() uses', unused);
console.log(`\nchecked ${files.length} files, ${Object.keys(EN).length} English entries`);
process.exit(missing.length || shadowed.length ? 1 : 0);
