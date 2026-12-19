import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs, { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { assertIsolated, isolateEachTest } from 'axolync-dev-tools/isolate';

const VARIABLE = 'AXOLYNC_TEST_OUTPUT_DIR';

/** Stand-ins for a runner's hooks, so a test can play the runner itself. */
function fakeRunner(options) {
  const hooks = {};
  const register = (name) => (callback) => { hooks[name] = callback; };
  isolateEachTest({ beforeEach: register('start'), afterEach: register('end'), afterAll: register('fileEnd') }, options);
  return hooks;
}

test('every test of this repo has a folder of its own', assertIsolated);

test('a nested test gets its own folder, then its outer test gets its own back', () => {
  const runner = fakeRunner();
  const before = process.env[VARIABLE];
  runner.start();
  const outer = process.env[VARIABLE];
  runner.start();
  const inner = process.env[VARIABLE];
  assert.equal(dirname(inner), outer);
  runner.end();
  assert.equal(process.env[VARIABLE], outer);
  assert.ok(existsSync(outer) && !existsSync(inner));
  runner.end();
  assert.equal(process.env[VARIABLE], before);
  assert.ok(!existsSync(outer));
});

test('prepare fills the folder and sets more variables for that test only', () => {
  const runner = fakeRunner({
    label: 'prepared',
    prepare(folder) {
      mkdirSync(join(folder, 'output'));
      return { DEV_TOOLS_NEW: join(folder, 'output'), DEV_TOOLS_OLD: undefined };
    },
  });
  process.env.DEV_TOOLS_OLD = 'old';
  try {
    runner.start();
    assert.match(process.env[VARIABLE], /prepared\.tmp-/u);
    assert.deepEqual(readdirSync(process.env[VARIABLE]), ['output']);
    assert.equal(process.env.DEV_TOOLS_NEW, join(process.env[VARIABLE], 'output'));
    assert.ok(!('DEV_TOOLS_OLD' in process.env));
    runner.end();
    assert.ok(!('DEV_TOOLS_NEW' in process.env));
    assert.equal(process.env.DEV_TOOLS_OLD, 'old');
  } finally {
    delete process.env.DEV_TOOLS_OLD;
  }
});

test('a folder that cannot be deleted fails its test by name, after the variables are back', () => {
  const runner = fakeRunner();
  const before = process.env[VARIABLE];
  runner.start();
  const folder = process.env[VARIABLE];
  writeFileSync(join(folder, 'file'), 'x');
  const locked = mock.method(fs, 'rmSync', () => { throw Object.assign(new Error('locked'), { code: 'EBUSY' }); });
  try {
    assert.throws(() => runner.end(), (error) => error.message.includes(folder) && error.cause.code === 'EBUSY');
  } finally {
    locked.mock.restore();
    fs.rmSync(folder, { recursive: true });
  }
  assert.equal(process.env[VARIABLE], before);
});

test('assertIsolated says what is missing', () => {
  const before = process.env[VARIABLE];
  try {
    delete process.env[VARIABLE];
    assert.throws(assertIsolated, /AXOLYNC_TEST_OUTPUT_DIR is not set\. The test command must load axolync-dev-tools/u);
    process.env[VARIABLE] = join(before, 'missing');
    assert.throws(assertIsolated, /AXOLYNC_TEST_OUTPUT_DIR is a missing folder/u);
  } finally {
    process.env[VARIABLE] = before;
  }
});
