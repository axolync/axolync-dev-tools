# axolync-dev-tools

Shared helpers for testing, CI and building Axolync projects.

- **Public.** Nothing private goes in here: no secrets, no product code, and nothing about any particular project.
- **Development only.** Install it as a dev dependency. It never ships in an app.
- **No runtime dependencies.** It needs Node 22 or newer, and loads with both `import` and `require`.

## Getting it

A project uses the checkout of this repo that sits beside it. Add these two lines to its `package.json`:

```json
{
  "scripts": {
    "preinstall": "node -e \"require('fs').existsSync('../axolync-dev-tools')||require('child_process').execSync('git clone -q --depth 1 https://github.com/axolync/axolync-dev-tools ../axolync-dev-tools',{stdio:'inherit'})\""
  },
  "devDependencies": {
    "axolync-dev-tools": "file:../axolync-dev-tools"
  }
}
```

- **With a checkout beside the project,** npm links to it, on whatever branch it is. Your changes work right away.
- **Without one,** as on a CI machine, the `preinstall` line clones the latest `master` there first.
- If the project's `package.json` is in a subfolder, use `../../axolync-dev-tools` in all three places.

There are no releases. Every project runs what is on `master`.

## A temp folder for every test

Each test gets an empty folder of its own. Its path is in the environment variable `AXOLYNC_TEST_OUTPUT_DIR`, and it is deleted when the test ends, pass or fail. When a test runs other tests, their folders go inside its own.

| Runner | What to add |
| --- | --- |
| `node --test` | `node --test --import axolync-dev-tools/isolate/node-test` |
| Jest | `"setupFilesAfterEnv": ["axolync-dev-tools/isolate/jest"]` in its config |
| Vitest | a setup file, listed in `test.setupFiles` (below) |

```js
// Vitest setup file
import { afterAll, afterEach, beforeEach } from 'vitest';
import { isolateEachTest } from 'axolync-dev-tools/isolate';

isolateEachTest({ beforeEach, afterEach, afterAll });
```

`isolateEachTest` works with any runner that has these hooks. Its second argument can add to every folder, and set more variables for the test:

```js
isolateEachTest({ beforeEach, afterEach, afterAll }, {
  prepare(folder) {
    mkdirSync(join(folder, 'output'));
    return { MY_OUTPUT_DIR: join(folder, 'output') };
  },
});
```

Add one test that fails when the test command stops loading the helper:

```js
import test from 'node:test';
import { assertIsolated } from 'axolync-dev-tools/isolate';

test('every test has its own temp folder', assertIsolated);
```

**Two limits:**
- The variable belongs to the whole process. Don't combine it with tests that run at the same time inside one process, such as `describe.concurrent`.
- Jest gives tests a copy of the environment. A program that a Jest test starts sees the folder only when the test passes `env: process.env`.

## More temp folders, in tests and scripts

```js
import { makeTempDir, withTempDir } from 'axolync-dev-tools/temp';

const folder = makeTempDir({ label: 'fixture' });

const size = withTempDir((folder) => build(folder));
```

- **`makeTempDir()`** returns the path of a new, empty folder. During a test, it is deleted with the test's own folder. Anywhere else, it is deleted when the test file or the process ends.
- **`withTempDir(work)`** deletes its folder as soon as `work` is done, also when it fails. `work` can be async.
- **Options for both:**
  - `label` starts the folder's name. The default is the name in the nearest `package.json`, and `temp` during a test.
  - `within` chooses the place, for example to rename the finished folder into place on the same drive.

Folders go in `axolync-dev-tools` inside the operating system's temp folder. When a run is killed, its folders stay behind. The next run that makes a folder in the same place deletes those that are more than 24 hours old.

## Finding code that bypasses it

```js
import { findDirectTempUse } from 'axolync-dev-tools/check';

findDirectTempUse(['tests', 'scripts']);
// [{ file: 'tests/a.test.mjs', line: 12, text: "const dir = mkdtempSync(join(tmpdir(), 'a-'));" }]
```

It reports code that calls Node's `tmpdir` or `mkdtemp` functions directly, or gives them another name. Comments and quoted text don't count.

## Working on it

```sh
npm ci
npm test
npm run test:install   # needs the network
```
