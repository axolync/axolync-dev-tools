'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { defaultPlace, deleteLater, deleteNow, makeFolder, makeFolderIn } = require('./lib/folders.cjs');

function currentTestFolder() {
  const folder = process.env.AXOLYNC_TEST_OUTPUT_DIR;
  return folder && fs.existsSync(folder) ? folder : '';
}

/**
 * Make a new, empty folder and return its path.
 *
 * During a test it goes inside that test's own folder and disappears with it. Anywhere else, or
 * with `within`, it is deleted when the test file or the process ends.
 */
function makeTempDir({ label, within } = {}) {
  const testFolder = within ? '' : currentTestFolder();
  // The folder of the test already names the project, and a short name keeps paths on Windows short.
  if (testFolder) return makeFolder(testFolder, label || 'temp');
  const folder = makeFolderIn(within ? path.resolve(within) : defaultPlace(), label);
  deleteLater(folder);
  return folder;
}

/** Pass a new folder to `work`, and delete it when `work` is done, also when it fails. */
function withTempDir(work, options) {
  const folder = makeTempDir(options);
  const failed = (error) => {
    try {
      deleteNow(folder);
    } catch {
      // The error from the work is the one that matters.
    }
    throw error;
  };
  const done = (result) => {
    deleteNow(folder);
    return result;
  };
  let result;
  try {
    result = work(folder);
  } catch (error) {
    return failed(error);
  }
  return typeof result?.then === 'function' ? result.then(done, failed) : done(result);
}

module.exports = { makeTempDir, withTempDir };
