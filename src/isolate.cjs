'use strict';

const fs = require('node:fs');
const {
  TEST_FOLDER_VARIABLE: VARIABLE, defaultPlace, deleteFolder, deleteFoldersMadeOutsideTests, makeFolderIn, makeFolderInTest,
} = require('./lib/folders.cjs');

function setVariable(name, value) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

/**
 * Give every test its own empty folder, named by AXOLYNC_TEST_OUTPUT_DIR, through the hooks of
 * any test runner.
 *
 * `prepare(folder)` may fill the folder, and may return more variables to set for the test. With
 * `afterAll`, folders made outside any test are deleted at the end of each test file.
 */
function isolateEachTest({ beforeEach, afterEach, afterAll }, { prepare, label } = {}) {
  // One entry per running test. A nested test sits on top of the test that contains it.
  const running = [];

  beforeEach(() => {
    // A test that runs inside another test, also in a process of its own, gets its folder in there.
    // So it is gone with the outer test, even when the inner run is killed.
    const folder = makeFolderInTest(label) ?? makeFolderIn(defaultPlace(), label);
    const before = new Map();
    running.push({ folder, before });
    const set = (variables) => {
      for (const [name, value] of Object.entries(variables)) {
        if (!before.has(name)) before.set(name, process.env[name]);
        setVariable(name, value);
      }
    };
    set({ [VARIABLE]: folder });
    set(prepare?.(folder) ?? {});
  });

  afterEach(() => {
    const test = running.pop();
    if (!test) return;
    for (const [name, value] of test.before) setVariable(name, value);
    deleteFolder(test.folder);
  });

  afterAll?.(() => {
    const [failure] = deleteFoldersMadeOutsideTests();
    if (failure) throw failure;
  });
}

/** Fail unless the running test has a folder of its own. */
function assertIsolated() {
  const folder = process.env[VARIABLE];
  if (folder && fs.existsSync(folder)) return;
  throw new Error(`This test has no temp folder of its own: ${VARIABLE} is ${folder ? 'a missing folder' : 'not set'}. `
    + 'The test command must load axolync-dev-tools, for example with "--import axolync-dev-tools/isolate/node-test".');
}

module.exports = { assertIsolated, isolateEachTest };
