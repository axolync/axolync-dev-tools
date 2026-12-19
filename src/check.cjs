'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SOURCE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/u;
const MAKERS = '(?<![\\w$])(?:tmpdir|mkdtemp(?:Sync|Disposable|DisposableSync)?)';
const DIRECT_USE = [
  new RegExp(`${MAKERS}\\s*\\(`, 'u'),
  // The same function under another name: `import { tmpdir as x }` or `const { tmpdir: x } = …`.
  new RegExp(`${MAKERS}\\s+as\\s+[\\w$]`, 'u'),
  new RegExp(`${MAKERS}\\s*:\\s*[\\w$]+[^{}]*\\}\\s*=[^=>]`, 'u'),
];
// Where a slash starts a regular expression instead of dividing.
const BEFORE_A_REGEX = /(?:^|[(,=:[!&|?{};+\-*%~^>]|\b(?:return|typeof|case|in|of|delete|void|throw|new|await|yield|else|do))$/u;

/**
 * Replace comments, quoted text and regular expressions with spaces. Line breaks stay, so line
 * numbers still match, and so does the code inside `${…}`.
 */
function codeOnly(source) {
  const out = source.split('');
  const bracesInTemplateCode = [];
  let at = 0;
  let recentCode = '';

  const blankFrom = (start) => {
    for (let i = start; i < at; i += 1) if (out[i] !== '\n' && out[i] !== '\r') out[i] = ' ';
  };

  const skipTo = (end) => {
    const start = at;
    at = end === -1 ? source.length : end;
    blankFrom(start);
  };

  /** Quoted text or a regular expression. Both end on their own line. */
  const skipQuoted = (quote) => {
    const start = at;
    let inBrackets = false;
    for (at += 1; at < source.length && source[at] !== '\n'; at += 1) {
      const char = source[at];
      if (char === '\\') at += 1;
      else if (quote === '/' && (char === '[' || char === ']')) inBrackets = char === '[';
      else if (char === quote && !inBrackets) break;
    }
    at = Math.min(at + (source[at] === quote ? 1 : 0), source.length);
    blankFrom(start);
    recentCode = ')';
  };

  /** Template text, up to its closing backtick or the next `${`. */
  const skipTemplateText = () => {
    const start = at;
    while (at < source.length && source[at] !== '`' && !source.startsWith('${', at)) at += source[at] === '\\' ? 2 : 1;
    at = Math.min(at, source.length);
    blankFrom(start);
    if (source[at] === '$') {
      at += 2;
      bracesInTemplateCode.push(0);
      recentCode = '';
    } else {
      at += 1;
      recentCode = ')';
    }
  };

  while (at < source.length) {
    const char = source[at];
    const depth = bracesInTemplateCode.length - 1;
    if (source.startsWith('//', at)) skipTo(source.indexOf('\n', at));
    else if (source.startsWith('/*', at)) {
      const end = source.indexOf('*/', at + 2);
      skipTo(end === -1 ? -1 : end + 2);
    } else if (char === "'" || char === '"') skipQuoted(char);
    else if (char === '/' && BEFORE_A_REGEX.test(recentCode.trimEnd())) skipQuoted('/');
    else if (char === '`') {
      at += 1;
      skipTemplateText();
    } else if (char === '}' && bracesInTemplateCode[depth] === 0) {
      bracesInTemplateCode.pop();
      at += 1;
      skipTemplateText();
    } else {
      if (depth >= 0 && char === '{') bracesInTemplateCode[depth] += 1;
      if (depth >= 0 && char === '}') bracesInTemplateCode[depth] -= 1;
      recentCode = (recentCode + char).slice(-12);
      at += 1;
    }
  }
  return out.join('');
}

function sourceFilesIn(target) {
  if (!fs.statSync(target).isDirectory()) return [target];
  return fs.readdirSync(target, { withFileTypes: true })
    .filter((entry) => entry.name !== 'node_modules' && !entry.name.startsWith('.'))
    .flatMap((entry) => {
      const found = path.join(target, entry.name);
      if (entry.isDirectory()) return sourceFilesIn(found);
      return entry.isFile() && SOURCE_FILE.test(entry.name) ? [found] : [];
    });
}

/**
 * Find code that makes temp folders with Node's own functions instead of this package.
 *
 * Takes files and folders, and returns `{ file, line, text }` for each line that calls `tmpdir` or
 * `mkdtemp`, in any form, or gives one of them another name.
 */
function findDirectTempUse(paths) {
  return paths.flatMap(sourceFilesIn).flatMap((file) => {
    const source = fs.readFileSync(file, 'utf8');
    if (!/tmpdir|mkdtemp/u.test(source)) return [];
    const lines = source.split('\n');
    return codeOnly(source).split('\n').flatMap((code, index) => (
      DIRECT_USE.some((use) => use.test(code)) ? [{ file, line: index + 1, text: lines[index].trim() }] : []
    ));
  });
}

module.exports = { findDirectTempUse };
