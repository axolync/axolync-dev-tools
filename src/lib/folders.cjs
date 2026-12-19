'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DAY_IN_SECONDS = 24 * 60 * 60;
const LEFTOVER = /\.tmp-([0-9a-z]{6,7})-[A-Za-z0-9]{6}$/u;
const MAX_LABEL_LENGTH = 40;
const TEST_FOLDER_VARIABLE = 'AXOLYNC_TEST_OUTPUT_DIR';

// One record per process, shared by every copy of this module that the process loads.
const shared = (globalThis[Symbol.for('axolync-dev-tools.folders')] ??= {
  outsideTests: new Set(),
  sweptPlaces: new Set(),
  listensForExit: false,
});

const nowInSeconds = () => Math.floor(Date.now() / 1000);

function nearestPackageName() {
  let folder = process.cwd();
  for (;;) {
    try {
      const { name } = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'));
      if (typeof name === 'string' && name) return name;
    } catch {
      // No readable package.json here: look one folder up.
    }
    const parent = path.dirname(folder);
    if (parent === folder) return 'temp';
    folder = parent;
  }
}

function toLabel(label) {
  const clean = String(label || nearestPackageName())
    .replace(/[^A-Za-z0-9._-]+/gu, '-')
    .replace(/^[-.]+/u, '')
    .slice(0, MAX_LABEL_LENGTH);
  return clean || 'temp';
}

/** Where folders go by default. It stays the same when a test points the system temp folder elsewhere. */
function defaultPlace() {
  // The native call also expands short Windows names such as RUNNER~1.
  return (shared.defaultPlace ??= path.join(fs.realpathSync.native(os.tmpdir()), 'axolync-dev-tools'));
}

function deleteFolder(folder) {
  try {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  } catch (cause) {
    throw new Error(`Could not delete the temp folder ${folder}: ${cause.message}`, { cause });
  }
}

function sweepLeftovers(place) {
  if (shared.sweptPlaces.has(place)) return;
  shared.sweptPlaces.add(place);
  for (const entry of fs.readdirSync(place, { withFileTypes: true })) {
    const made = entry.isDirectory() && LEFTOVER.exec(entry.name);
    if (!made || nowInSeconds() - Number.parseInt(made[1], 36) <= DAY_IN_SECONDS) continue;
    try {
      deleteFolder(path.join(place, entry.name));
    } catch {
      // Something still uses it. A later run tries again.
    }
  }
}

function makeFolder(place, label) {
  return fs.mkdtempSync(path.join(place, `${toLabel(label)}.tmp-${nowInSeconds().toString(36)}-`));
}

/** Make a folder directly in a place, after deleting the leftovers of killed runs there. */
function makeFolderIn(place, label) {
  fs.mkdirSync(place, { recursive: true });
  sweepLeftovers(place);
  return makeFolder(place, label);
}

/** Make a folder inside the folder of the running test. Returns nothing when there is no such test. */
function makeFolderInTest(label) {
  const testFolder = process.env[TEST_FOLDER_VARIABLE];
  if (!testFolder || !fs.existsSync(testFolder)) return undefined;
  // The folder of the test already names the project, and a short name keeps paths on Windows short.
  return makeFolder(testFolder, label || 'temp');
}

function deleteFoldersMadeOutsideTests() {
  const failures = [];
  for (const folder of shared.outsideTests) {
    shared.outsideTests.delete(folder);
    try {
      deleteFolder(folder);
    } catch (error) {
      failures.push(error);
    }
  }
  return failures;
}

/** Delete this folder when the test file or the process ends, unless it is deleted earlier. */
function deleteLater(folder) {
  shared.outsideTests.add(folder);
  if (shared.listensForExit) return;
  shared.listensForExit = true;
  process.on('exit', () => {
    for (const error of deleteFoldersMadeOutsideTests()) console.error(error.message);
  });
}

function deleteNow(folder) {
  shared.outsideTests.delete(folder);
  deleteFolder(folder);
}

module.exports = {
  TEST_FOLDER_VARIABLE, defaultPlace, deleteFolder, deleteFoldersMadeOutsideTests, deleteLater, deleteNow, makeFolderIn, makeFolderInTest,
};
