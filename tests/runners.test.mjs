import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { makeTempDir } from 'axolync-dev-tools/temp';
import { repoRoot, systemTempIs } from './support/run-node.mjs';

// The same tests for every runner. Each one logs what it saw, and the checks below read the log.
const PROJECT_TESTS = `
const own = () => process.env.AXOLYNC_TEST_OUTPUT_DIR;
const log = (name, facts) => fs.appendFileSync(process.env.DEV_TOOLS_LOG, JSON.stringify({ name, ...facts }) + '\\n');
const outside = makeTempDir({ label: 'outside' });
log('outside', { folder: outside });
let first;

test('first', () => {
  assertIsolated();
  first = own();
  log('first', { folder: first, inside: fs.readdirSync(first) });
  fs.writeFileSync(path.join(first, 'file'), 'x');
  log('extra', { folder: makeTempDir(), parent: first });
});

test('second', () => {
  log('second', { folder: own(), inside: fs.readdirSync(own()), firstIsGone: !fs.existsSync(first), outsideStays: fs.existsSync(outside) });
});

test('a test that fails', () => {
  log('failing', { folder: own(), inside: fs.readdirSync(own()) });
  throw new Error('planted failure');
});

test('a test that starts a program', () => {
  const program = "console.log(require('axolync-dev-tools/temp').makeTempDir()); process.kill(process.pid, 'SIGKILL');";
  // Jest gives a test a copy of the environment, so the test has to pass it on.
  const { stdout } = spawnSync(process.execPath, ['-e', program], { encoding: 'utf8', env: process.env });
  log('program', { folder: stdout.trim(), parent: own() });
});
`;

const MODULE_IMPORTS = `import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { assertIsolated } from 'axolync-dev-tools/isolate';
import { makeTempDir } from 'axolync-dev-tools/temp';
`;

const runners = {
  'node --test': {
    files: {
      'package.json': '{"name":"project","type":"module"}',
      'project.test.mjs': `import { after, test } from 'node:test';\n${MODULE_IMPORTS}${PROJECT_TESTS}
test('outer', async (t) => {
  const outer = own();
  let inner;
  await t.test('inner', () => { inner = own(); });
  log('nested', { folder: inner, innerIsGone: !fs.existsSync(inner), differs: inner !== outer, outerIsBack: own() === outer && fs.existsSync(outer) });
});
after(() => log('end', { variable: own() }));`,
    },
    command: ['--test', '--import', 'axolync-dev-tools/isolate/node-test'],
    nested: true,
  },
  Vitest: {
    needs: 'vitest',
    files: {
      'package.json': '{"name":"project","type":"module"}',
      'vitest.config.mjs': "export default { test: { setupFiles: ['./setup.mjs'] } };",
      'setup.mjs': `import { afterAll, afterEach, beforeEach } from 'vitest';
import { isolateEachTest } from 'axolync-dev-tools/isolate';
isolateEachTest({ beforeEach, afterEach, afterAll });`,
      'project.test.mjs': `import { afterAll, test } from 'vitest';\n${MODULE_IMPORTS}${PROJECT_TESTS}
afterAll(() => log('end', { variable: own() }));`,
    },
    command: ['node_modules/vitest/vitest.mjs', 'run'],
  },
  Jest: {
    needs: 'jest',
    files: {
      'package.json': '{"name":"project"}',
      'jest.config.json': '{"testEnvironment":"node","setupFilesAfterEnv":["axolync-dev-tools/isolate/jest"]}',
      'project.test.js': `const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { assertIsolated } = require('axolync-dev-tools/isolate');
const { makeTempDir } = require('axolync-dev-tools/temp');
${PROJECT_TESTS}
afterAll(() => log('end', { variable: own() }));`,
    },
    command: ['node_modules/jest/bin/jest.js'],
  },
};

for (const [name, { files, command, needs, nested }] of Object.entries(runners)) {
  test(`${name}: every test has its own folder, and nothing is left behind`, () => {
    const project = makeTempDir({ label: 'project' });
    const systemTemp = makeTempDir({ label: 'system-temp' });
    mkdirSync(join(project, 'node_modules'));
    symlinkSync(repoRoot, join(project, 'node_modules', 'axolync-dev-tools'), 'junction');
    if (needs) symlinkSync(join(repoRoot, 'node_modules', needs), join(project, 'node_modules', needs), 'junction');
    for (const [file, text] of Object.entries(files)) writeFileSync(join(project, file), text);
    const logFile = join(systemTemp, 'log');

    const run = spawnSync(process.execPath, command, {
      cwd: project,
      encoding: 'utf8',
      env: { ...process.env, NODE_TEST_CONTEXT: undefined, NODE_OPTIONS: undefined, ...systemTempIs(systemTemp), DEV_TOOLS_LOG: logFile, AXOLYNC_TEST_OUTPUT_DIR: 'the-old-value' },
    });
    const output = run.stdout + run.stderr;
    assert.notEqual(run.status, 0, 'the planted failure must fail the run');
    assert.match(output, /planted failure/u);
    assert.ok(existsSync(logFile), output);

    const seen = Object.fromEntries(readFileSync(logFile, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).map((entry) => [entry.name, entry]));
    assert.deepEqual(Object.keys(seen).sort(), ['end', 'extra', 'failing', 'first', ...(nested ? ['nested'] : []), 'outside', 'program', 'second'].sort(), output);
    for (const test of ['first', 'second', 'failing']) assert.deepEqual(seen[test].inside, [], `${test} started with an empty folder`);
    assert.equal(new Set([seen.first.folder, seen.second.folder, seen.failing.folder]).size, 3);
    for (const inside of ['extra', 'program']) assert.equal(dirname(seen[inside].folder), seen[inside].parent);
    assert.ok(seen.second.firstIsGone && seen.second.outsideStays);
    if (nested) assert.ok(seen.nested.differs && seen.nested.innerIsGone && seen.nested.outerIsBack);
    assert.equal(seen.end.variable, 'the-old-value');

    const place = join(systemTemp, 'axolync-dev-tools');
    assert.equal(dirname(seen.first.folder), place);
    assert.deepEqual(readdirSync(place), [], 'nothing is left behind');
  });
}

test('a test command that does not load the helper is noticed', () => {
  const project = makeTempDir({ label: 'project' });
  mkdirSync(join(project, 'node_modules'));
  symlinkSync(repoRoot, join(project, 'node_modules', 'axolync-dev-tools'), 'junction');
  writeFileSync(join(project, 'wiring.test.mjs'), `import test from 'node:test';
import { assertIsolated } from 'axolync-dev-tools/isolate';
test('every test has its own temp folder', assertIsolated);`);
  const run = (...options) => spawnSync(process.execPath, ['--test', ...options], {
    cwd: project, encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined, AXOLYNC_TEST_OUTPUT_DIR: undefined },
  });
  assert.equal(run('--import', 'axolync-dev-tools/isolate/node-test').status, 0);
  const without = run();
  assert.notEqual(without.status, 0);
  assert.match(without.stdout, /This test has no temp folder of its own/u);
});

test('an inner run that is killed leaves nothing after its outer test', () => {
  const systemTemp = makeTempDir({ label: 'system-temp' });
  const project = makeTempDir({ label: 'project' });
  mkdirSync(join(project, 'node_modules'));
  symlinkSync(repoRoot, join(project, 'node_modules', 'axolync-dev-tools'), 'junction');
  writeFileSync(join(project, 'package.json'), '{"name":"project","type":"module"}');
  writeFileSync(join(project, 'inner.mjs'), `import test from 'node:test';
test('killed', () => { process.kill(process.pid, 'SIGKILL'); });`);
  writeFileSync(join(project, 'outer.test.mjs'), `import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
test('outer', () => {
  spawnSync(process.execPath, ['--import', 'axolync-dev-tools/isolate/node-test', 'inner.mjs'], { env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
  if (readdirSync(process.env.AXOLYNC_TEST_OUTPUT_DIR).length !== 1) throw new Error('the inner run must leave its folder here');
});`);
  const run = spawnSync(process.execPath, ['--test', '--import', 'axolync-dev-tools/isolate/node-test'], {
    cwd: project, encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined, ...systemTempIs(systemTemp), AXOLYNC_TEST_OUTPUT_DIR: undefined },
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(readdirSync(join(systemTemp, 'axolync-dev-tools')), []);
});
