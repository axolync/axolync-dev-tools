import test, { after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { makeTempDir, withTempDir } from 'axolync-dev-tools/temp';
import { runNode, sourceUrl } from './support/run-node.mjs';

const work = mkdtempSync(join(realpathSync.native(tmpdir()), 'dev-tools-own-tests-'));
after(() => rmSync(work, { recursive: true, force: true }));

let systemTemp;
let place;
let count = 0;
beforeEach(() => {
  systemTemp = join(work, `system-temp-${(count += 1)}`);
  place = join(systemTemp, 'axolync-dev-tools');
});

const useTemp = `import { makeTempDir, withTempDir } from ${JSON.stringify(sourceUrl('temp.cjs'))};`;
const left = () => (existsSync(place) ? readdirSync(place) : []);

test('a folder is new, empty and named after the project', () => {
  const run = runNode(`${useTemp}
    import { readdirSync } from 'node:fs';
    const folder = makeTempDir();
    console.log(JSON.stringify({ folder, inside: readdirSync(folder) }));`, { systemTemp });
  const { folder, inside } = JSON.parse(run.stdout);
  assert.equal(dirname(folder), place);
  assert.match(basename(folder), /^axolync-dev-tools\.tmp-[0-9a-z]{6,7}-[A-Za-z0-9]{6}$/u);
  assert.deepEqual(inside, []);
});

test('a label is cleaned up and kept short', () => {
  const name = basename(makeTempDir({ label: `my app: ${'x'.repeat(80)}`, within: work }));
  assert.match(name, /^my-app-x+\.tmp-/u);
  assert.equal(name.split('.tmp-')[0].length, 40);
});

for (const [how, end, status] of [
  ['a normal end', '', 0],
  ['process.exit', 'process.exit(3);', 3],
  ['an uncaught error', 'throw new Error("planted");', 1],
]) {
  test(`folders are deleted after ${how}`, () => {
    const run = runNode(`${useTemp}
      import { writeFileSync } from 'node:fs';
      for (const label of ['one', 'two']) writeFileSync(makeTempDir({ label }) + '/file', 'x');
      ${end}`, { systemTemp });
    assert.equal(run.status, status, run.stderr);
    assert.deepEqual(left(), []);
  });
}

test('during a test, a folder goes inside the folder of that test', () => {
  const testFolder = join(work, 'a-test');
  mkdirSync(testFolder);
  const run = runNode(`${useTemp} console.log(makeTempDir());`, { systemTemp, env: { AXOLYNC_TEST_OUTPUT_DIR: testFolder } });
  assert.equal(dirname(run.stdout), testFolder);
  assert.match(basename(run.stdout), /^temp\.tmp-/u);
  assert.deepEqual(left(), []);
});

test('the place stays the same when the system temp folder changes during the run', () => {
  const elsewhere = join(work, 'elsewhere');
  mkdirSync(elsewhere);
  const run = runNode(`${useTemp} const first = makeTempDir(); process.env.TEMP = process.env.TMP = process.env.TMPDIR = ${JSON.stringify(elsewhere)}; console.log(first + '\\n' + makeTempDir());`, { systemTemp });
  assert.deepEqual(run.stdout.split('\n').map(dirname), [place, place]);
  assert.deepEqual(left(), []);
});

test('a variable that names a missing folder is ignored', () => {
  const run = runNode(`${useTemp} console.log(makeTempDir());`, { systemTemp, env: { AXOLYNC_TEST_OUTPUT_DIR: join(work, 'missing') } });
  assert.equal(dirname(run.stdout), place);
});

test('within chooses the place, makes it when missing, and wins over the folder of a test', () => {
  const chosen = join(work, 'chosen', 'deep');
  const run = runNode(`${useTemp} console.log(makeTempDir({ within: ${JSON.stringify(chosen)} }));`,
    { systemTemp, env: { AXOLYNC_TEST_OUTPUT_DIR: work } });
  assert.equal(dirname(run.stdout), chosen);
  assert.deepEqual(readdirSync(chosen), []);
});

test('a folder that was moved away stays where it was moved', () => {
  const chosen = join(work, 'moving');
  const run = runNode(`${useTemp}
    import { renameSync, writeFileSync } from 'node:fs';
    const folder = makeTempDir({ within: ${JSON.stringify(chosen)} });
    writeFileSync(folder + '/file', 'x');
    renameSync(folder, ${JSON.stringify(join(chosen, 'final'))});`, { systemTemp });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
  assert.deepEqual(readdirSync(chosen), ['final']);
  assert.ok(existsSync(join(chosen, 'final', 'file')));
});

test('withTempDir passes on the result and deletes the folder', async () => {
  let folder;
  assert.equal(withTempDir((made) => { folder = made; writeFileSync(join(made, 'file'), 'x'); return 7; }, { within: work }), 7);
  assert.ok(!existsSync(folder));
  const later = withTempDir(async (made) => { folder = made; await null; assert.ok(existsSync(made)); return 8; }, { within: work });
  assert.ok(existsSync(folder), 'the folder stays while the work is still going');
  assert.equal(await later, 8);
  assert.ok(!existsSync(folder));
});

test('withTempDir passes on an error and still deletes the folder', async () => {
  let folder;
  assert.throws(() => withTempDir((made) => { folder = made; throw new Error('planted'); }, { within: work }), /^Error: planted$/u);
  assert.ok(!existsSync(folder));
  await assert.rejects(withTempDir(async (made) => { folder = made; throw new Error('planted later'); }, { within: work }), /^Error: planted later$/u);
  assert.ok(!existsSync(folder));
});

test('withTempDir accepts a folder that the work moved away', () => {
  withTempDir((made) => renameSync(made, join(work, 'moved-by-work')), { within: work });
  assert.ok(existsSync(join(work, 'moved-by-work')));
});

test('a failed deletion names the folder, but never hides the error of the work', () => {
  const locked = mock.method(fs, 'rmSync', () => { throw Object.assign(new Error('locked'), { code: 'EBUSY' }); });
  try {
    let folder;
    assert.throws(() => withTempDir((made) => { folder = made; }, { within: work }), (error) => error.message.includes(folder) && error.cause.code === 'EBUSY');
    assert.throws(() => withTempDir(() => { throw new Error('planted'); }, { within: work }), /^Error: planted$/u);
  } finally {
    locked.mock.restore();
  }
});

test('read-only files are deleted too', () => {
  let folder;
  withTempDir((made) => { folder = made; writeFileSync(join(made, 'locked'), 'x'); chmodSync(join(made, 'locked'), 0o444); }, { within: work });
  assert.ok(!existsSync(folder));
});

test('a link is deleted and its target is left alone', () => {
  const target = join(work, 'target');
  mkdirSync(target);
  writeFileSync(join(target, 'keep'), 'x');
  let folder;
  withTempDir((made) => { folder = made; symlinkSync(target, join(made, 'link'), 'junction'); }, { within: work });
  assert.ok(!existsSync(folder));
  assert.ok(existsSync(join(target, 'keep')));
});

test('leftovers older than a day are deleted, and nothing else is', () => {
  const name = (label, hoursOld) => `${label}.tmp-${Math.floor(Date.now() / 1000 - hoursOld * 3600).toString(36)}-AbC123`;
  mkdirSync(place, { recursive: true });
  const keep = [name('young', 23), name('a-file', 48), name('a-link', 48), 'unrelated', 'old.tmp-not-ours'];
  mkdirSync(join(place, name('killed', 25)));
  writeFileSync(join(place, name('killed', 25), 'file'), 'x');
  mkdirSync(join(place, keep[0]));
  writeFileSync(join(place, keep[1]), 'x');
  mkdirSync(join(work, 'link-target'));
  symlinkSync(join(work, 'link-target'), join(place, keep[2]), 'junction');
  mkdirSync(join(place, keep[3]));
  mkdirSync(join(place, keep[4]));
  mkdirSync(join(systemTemp, name('outside-the-place', 48)));

  const run = runNode(`${useTemp} makeTempDir();`, { systemTemp });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(left().sort(), keep.sort());
  assert.ok(readdirSync(systemTemp).some((entry) => entry.startsWith('outside-the-place')));
});

test('import and require give the same functions', () => {
  const run = runNode(`import { createRequire } from 'node:module';
    import * as imported from 'axolync-dev-tools/temp';
    const required = createRequire(import.meta.url)('axolync-dev-tools/temp');
    console.log(imported.makeTempDir === required.makeTempDir && imported.withTempDir === required.withTempDir);`, { systemTemp });
  assert.equal(run.stdout, 'true', run.stderr);
});
