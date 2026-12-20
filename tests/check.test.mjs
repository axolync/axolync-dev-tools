import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findDirectTempUse } from 'axolync-dev-tools/check';
import { makeTempDir } from 'axolync-dev-tools/temp';

function linesFound(source, name = 'file.mjs') {
  const file = join(makeTempDir(), name);
  writeFileSync(file, source);
  return findDirectTempUse([file]).map(({ line }) => line);
}

test('every form of a direct call is found, with its file, line and text', () => {
  const file = join(makeTempDir(), 'direct.mjs');
  writeFileSync(file, [
    "import os, { tmpdir } from 'node:os';",
    "const a = fs.mkdtempSync(path.join(os.tmpdir(), 'a-'));",
    '  const b = await mkdtemp (b);',
    'using c = fs.mkdtempDisposableSync(prefix);',
    'const d = await fs.promises.mkdtempDisposable(prefix);',
    'const e = tmpdir();',
  ].join('\r\n'));
  assert.deepEqual(findDirectTempUse([file]), [
    { file, line: 2, text: "const a = fs.mkdtempSync(path.join(os.tmpdir(), 'a-'));" },
    { file, line: 3, text: 'const b = await mkdtemp (b);' },
    { file, line: 4, text: 'using c = fs.mkdtempDisposableSync(prefix);' },
    { file, line: 5, text: 'const d = await fs.promises.mkdtempDisposable(prefix);' },
    { file, line: 6, text: 'const e = tmpdir();' },
  ]);
});

test('giving one of the functions another name is found', () => {
  assert.deepEqual(linesFound("import { tmpdir as systemTemp } from 'node:os';\nconst { mkdtempSync: make, rmSync } = fs;\n"), [1, 2]);
});

test('comments, quoted text and other names are not calls', () => {
  assert.deepEqual(linesFound([
    '// tmpdir()',
    '/* mkdtempSync(',
    '   mkdtempSync() */ const a = 1;',
    "const b = 'mkdtempSync()' + \"tmpdir()\" + 'it\\'s tmpdir()';",
    'const c = `mkdtempSync()',
    'tmpdir() ${a} tmpdir()`;',
    'const d = /tmpdir()[/]tmpdir()/u.test(a);',
    'const e = { tmpdir: folder, other: 1 }; myMkdtempSync(); $tmpdir(); resolveTmpdir();',
    'run({ mkdtempSync: fake });',
    "import { tmpdir } from 'node:os';",
  ].join('\n')), []);
});

test('code around quoted text and inside a template is still read', () => {
  assert.deepEqual(linesFound([
    "const a = 'x'; const b = tmpdir();",
    'const c = `${ { x: tmpdir() }.x } and `;',
    'const d = `${`${tmpdir()}`}`;',
    'const e = a / 2; const f = tmpdir(); // 1 / 2',
    'const g = list.map((x) => /"/u.test(x)); tmpdir();',
    "return /'/u; tmpdir();",
    'const h = (a) / 2 + tmpdir() / 3;',
    '/* note */ tmpdir();',
  ].join('\n')), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('a folder is searched in full, apart from node_modules, dot folders and other files', () => {
  const folder = makeTempDir();
  for (const inside of ['deep/er', 'node_modules/x', '.hidden']) mkdirSync(join(folder, inside), { recursive: true });
  const found = ['a.js', 'b.cjs', 'c.ts', 'd.mts', 'e.tsx', 'deep/er/f.mjs'];
  for (const file of [...found, 'node_modules/x/g.js', '.hidden/h.js', 'notes.md', 'data.json']) writeFileSync(join(folder, file), 'tmpdir();');
  assert.deepEqual(findDirectTempUse([folder]).map(({ file }) => file).sort(), found.map((file) => join(folder, file)).sort());
});
