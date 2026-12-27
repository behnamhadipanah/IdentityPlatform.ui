// Checks the interface texts: every English text has a Persian translation with the same placeholders, no translation
// is left over, and no template shows text that skips translation. Run with `npm run i18n` (part of `npm test`).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ng from '@angular/compiler';
import ts from 'typescript';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const SHARED = 'projects/libs/shared/src/fa.ts';
const APPS = ['admin-console', 'account-console', 'login'];
const TEXT_ATTRIBUTES = new Set(['title', 'subtitle', 'placeholder', 'aria-label', 'alt', 'navLabel', 'nameLabel', 'addLabel']);
/** Placeholders that show sample input (names, URLs, claim values) rather than words to read. */
const SAMPLE = /^([a-z(<]|X-|https?:|NameID$|Corporate SSO$)/;
/** Names that are the same in both languages. */
const NAMES = new Set(['OpenID Connect', 'SAML 2.0', 'openid-configuration']);
const problems = [];

function sources(dir) {
  return readdirSync(join(root, dir), { recursive: true })
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && !f.endsWith('fa.ts'))
    .map((f) => join(dir, f));
}

const hasWords = (text) => /[A-Za-z]{2,}/.test(text);
const clean = (text) => text.replace(/\s+/g, ' ').trim();

/** Every string literal a pipe argument can evaluate to: 'a', cond ? 'a' : 'b', x ?? 'a'. */
function literals(ast) {
  if (ast instanceof ng.ASTWithSource || ast instanceof ng.ParenthesizedExpression) return literals(ast.ast ?? ast.expression);
  if (ast instanceof ng.LiteralPrimitive) return typeof ast.value === 'string' ? [ast.value] : [];
  if (ast instanceof ng.Conditional) return [...literals(ast.trueExp), ...literals(ast.falseExp)];
  if (ast instanceof ng.Binary && ['??', '||'].includes(ast.operation)) return [...literals(ast.left), ...literals(ast.right)];
  return [];
}

function templateTexts(template, file) {
  const texts = new Set();
  const parsed = ng.parseTemplate(template, file, { preserveWhitespaces: true });
  for (const error of parsed.errors ?? []) problems.push(`${file}: ${error.msg}`);

  class Expressions extends ng.RecursiveAstVisitor {
    visitPipe(ast, context) {
      if (ast.name === 't') literals(ast.exp).forEach((l) => texts.add(l));
      super.visitPipe(ast, context);
    }
    visitInterpolation(ast, context) {
      ast.strings.filter(hasWords).forEach((s) => problems.push(`${file}: untranslated text "${clean(s)}"`));
      ast.expressions.flatMap(literals).filter((l) => /[A-Za-z]{2,}/.test(l) && !/^[A-Z]+$/.test(l)).forEach((l) => problems.push(`${file}: untranslated text "${l}"`));
      super.visitInterpolation(ast, context);
    }
  }
  const expressions = new Expressions();
  const visitExpression = (ast) => ast && ast.visit(expressions, null);

  class Nodes extends ng.TmplAstRecursiveVisitor {
    visitElement(element) {
      if (element.name === 'code') {
        return;
      }
      if (element.name === 'ip-coded-text') {
        const text = element.attributes.find((a) => a.name === 'text');
        if (text) texts.add(text.value);
      }
      super.visitElement(element);
    }
    visitTextAttribute(attribute) {
      if (TEXT_ATTRIBUTES.has(attribute.name) && hasWords(attribute.value) && !SAMPLE.test(attribute.value)) {
        problems.push(`${file}: untranslated ${attribute.name} "${attribute.value}"`);
      }
    }
    visitText(text) {
      if (hasWords(text.value) && !NAMES.has(clean(text.value))) problems.push(`${file}: untranslated text "${clean(text.value)}"`);
    }
    visitBoundText(text) { visitExpression(text.value); }
    visitBoundAttribute(attribute) { visitExpression(attribute.value); }
    visitBoundEvent(event) { visitExpression(event.handler); }
    visitLetDeclaration(declaration) { visitExpression(declaration.value); }
    visitIfBlockBranch(branch) { visitExpression(branch.expression); super.visitIfBlockBranch(branch); }
  }
  ng.tmplAstVisitAll(new Nodes(), parsed.nodes);
  return texts;
}

/** Texts used in a file: t('…') and msg('…') calls, the pipes in its template, and its i18n comments. */
function fileTexts(file) {
  const texts = new Set();
  const source = ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true);
  const strings = (node) =>
    ts.isStringLiteralLike(node) ? [node.text]
    : ts.isConditionalExpression(node) ? [...strings(node.whenTrue), ...strings(node.whenFalse)]
    : [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['t', 'msg'].includes(node.expression.text) && node.arguments.length) {
      strings(node.arguments[0]).forEach((s) => texts.add(s));
    }
    if (ts.isPropertyAssignment(node) && node.name.getText() === 'template' && ts.isStringLiteralLike(node.initializer)) {
      templateTexts(node.initializer.text, file).forEach((s) => texts.add(s));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  // Values that only exist at run time are listed in a comment: // i18n: 'Active', 'Suspended'
  for (const [, list] of source.text.matchAll(/^\/\/ i18n: (.+)$/gm)) {
    for (const [, text] of list.matchAll(/'([^']+)'/g)) texts.add(text);
  }
  return texts;
}

function catalogue(file) {
  const entries = new Map();
  const source = ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && ts.isStringLiteralLike(node.initializer)) {
      if (entries.has(node.name.text)) problems.push(`${file}: "${node.name.text}" is translated twice`);
      entries.set(node.name.text, node.initializer.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return entries;
}

const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();

function check(file, used, available) {
  const own = catalogue(file);
  for (const text of used) {
    if (!own.has(text) && !available.has(text)) problems.push(`${relative(root, join(root, file))}: missing "${text}"`);
  }
  for (const [text, translation] of own) {
    if (!used.has(text)) problems.push(`${file}: unused "${text}"`);
    if (available.has(text)) problems.push(`${file}: "${text}" is already in ${SHARED}`);
    if (placeholders(text) !== placeholders(translation)) problems.push(`${file}: placeholders differ in "${text}"`);
  }
  return own;
}

const collect = (dirs) => new Set(dirs.flatMap(sources).flatMap((f) => [...fileTexts(f)]));
const shared = check(SHARED, collect(['projects/libs']), new Map());
let count = shared.size;
for (const app of APPS) {
  count += check(`projects/${app}/src/fa.ts`, collect([`projects/${app}/src`]), shared).size;
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s) with the interface texts.`);
  process.exit(1);
}
console.log(`Interface texts: ${count} translated to Persian.`);
