# Seed 01 (P1): Temp folders that always get cleaned up

Priority: P1
Owner: axolync-dev-tools

## Summary

Tests and build scripts need temporary folders. When every project writes its own code for them, some folders are never deleted, and a killed run leaves its folders behind for good.

Give this package one set of temp-folder helpers for Node:
- every test gets its own folder, deleted when the test ends;
- tests and build scripts can ask for more folders, and those are always deleted too;
- folders left behind by killed runs are deleted later.

## Product Context

- **Why not only Node's own functions:** `fs.mkdtemp` makes a folder, but deleting it is left to each caller. Node 24's `fs.mkdtempDisposable` can delete it at the end of a block, but this package supports Node 22, and neither function helps after a killed run.
- **Who uses it:** projects that run their tests with `node --test`, Vitest or Jest, and Node build scripts.
- **How a project gets it:** from a checkout of this repo beside the project.
  - The project lists it as the dev dependency `file:../axolync-dev-tools`, which npm turns into a link to that folder.
  - One `preinstall` line in the project clones this repo's `master` there when the folder is missing. So a CI machine gets the latest `master`, and a developer who has the folder uses their own copy, on whatever branch it is.
  - Because this repo is public, none of it needs an account or a token.
  - Tested on 2026-12-19 with npm 10, 11 and 12: `npm ci` links the folder, never changes what is in it, and still passes after this repo's `package.json` changed.

## Technical Constraints

### What the package offers

| Import | What it is for |
| --- | --- |
| `axolync-dev-tools/temp` | `makeTempDir()` and `withTempDir()`, for tests and build scripts |
| `axolync-dev-tools/isolate/node-test` | a folder per test for `node --test`, loaded with `--import` |
| `axolync-dev-tools/isolate/jest` | the same for Jest, listed in `setupFilesAfterEnv` |
| `axolync-dev-tools/isolate` | `isolateEachTest()`, for Vitest and for a project that needs its own setup, and `assertIsolated()` |
| `axolync-dev-tools/check` | `findDirectTempUse()`, which finds code that bypasses the helpers |

### Where folders go

- Unless the caller chooses a place, every folder is made inside one parent folder, `axolync-dev-tools`, in the operating system's temp folder.
- A caller can choose another place with `within`. A build script needs that when it renames the finished folder into place, because renaming only works on the same drive.
- A folder's name is its label, a fixed marker, its creation time and a random part, in that order. Unless the caller gives a label, it is the name in the nearest `package.json`, or `temp` inside a test's folder.
- Paths are absolute. In the operating system's temp folder, links and short Windows names are resolved.

### One folder per test

- Before each test, the helper makes an empty folder and puts its path in the environment variable `AXOLYNC_TEST_OUTPUT_DIR`.
- After the test, pass or fail, it deletes the folder and puts the variable back to what it was. Nested tests therefore work: each gets its own folder inside the outer test's, then the outer test gets its own back.
- If the folder can't be deleted, the test fails and the error names the folder.
- `isolateEachTest({ beforeEach, afterEach }, { prepare })` does the same with the hooks it is given.
  - `prepare(folder)` may create things in the folder, and may return more environment variables to set for that test. They are put back afterwards too.
  - The two ready-made entries call it with their runner's own hooks and no options.
  - Vitest has no ready-made entry. A linked package can't load the project's own Vitest, so a Vitest project passes its hooks in, from its own setup file.
  - It also takes the runner's hook for the end of a test file, and then deletes the folders made outside any test. Jest needs that, because it never passes on the end of the process.
- `assertIsolated()` fails with a clear message when the running test has no folder of its own. A project calls it from one test, to notice when its test command stops loading the helper.
- **Known limit:** an environment variable belongs to the whole process. Tests that run at the same time inside one process would share it, so the README says not to combine the two.

### Asking for a folder

- `makeTempDir({ label, within })` returns the path of a new, empty folder.
  - Without `within`, while `AXOLYNC_TEST_OUTPUT_DIR` names an existing folder, the new one is made inside it and disappears with it. This also covers programs that a test starts. In Jest, the test has to pass `env: process.env` to them, because Jest gives tests a copy of the environment.
  - Otherwise it is deleted when the process exits, including after an uncaught error.
  - A folder that the caller has moved away by then is gone from its old path, so there is nothing to delete, and that is not an error.
- `withTempDir(work, { label, within })` makes a folder, passes its path to `work`, and deletes it when `work` is done, also when it throws.
  - It returns what `work` returns, and waits when that is a promise.
  - When both `work` and the deletion fail, the error from `work` is the one thrown.

### Deleting

- Deletion retries for a short time, because Windows can keep a file locked for a moment after it is closed.
- A link inside a folder is removed without touching what it points to.
- **Leftovers of killed runs:** the first time a process makes a folder in a place, the helper also deletes the leftovers there that were created more than 24 hours ago, going by the time in their names.
  - It only deletes folders directly inside that place whose names have its marker.
  - A leftover it can't delete is skipped and tried again next time.
- It installs no signal handlers, so it never changes how a program stops.

### Finding code that bypasses it

- `findDirectTempUse(paths)` reads the given files, and the JavaScript and TypeScript files in the given folders. It returns the file, line and text of every direct call to `tmpdir` or `mkdtemp` (all its forms), and of imports that rename them.
- It ignores comments and quoted text. Inside a given folder it skips `node_modules` and folders whose name starts with a dot.
- It reports only. It has no list of exceptions.

### The package

- **No runtime dependencies,** and Node 22 or newer.
- **One implementation,** written as CommonJS, because Jest can't load ES modules with `require`. Both `import` and `require` reach it.
- **TypeScript declarations** for every import above.
- **There are no releases.** Every project runs what is on `master`, so a change must not break projects that already use an entry.
- **This repo's own tests** run with `axolync-dev-tools/isolate/node-test`.
- **CI runs the tests on Windows, macOS and Linux,** because deleting files differs between them.

## Acceptance Criteria

- **A folder per test,** proven with `node --test`, Vitest and Jest:
  - each test sees its own empty folder in `AXOLYNC_TEST_OUTPUT_DIR`;
  - it is gone afterwards, for passing and failing tests and for nested ones;
  - the variable has its old value back.
- **`prepare`** can add folders and variables, and the variables are gone after the test.
- **`assertIsolated()`** passes with the helper loaded and fails without it.
- **`makeTempDir()`** folders are gone after the test that made them, after a normal exit and after an uncaught error. One made by a program that a test started is gone after that test.
- **`within`** puts the folder in the given place for both functions. Renaming the folder away first causes no error.
- **`withTempDir()`** deletes its folder after success, after a throw and after a rejected promise, and passes on the result or the error of `work`.
- **A killed run's folder** is deleted by a later run in the same place once it is more than 24 hours old. A newer one, and anything without the marker in its name, is left alone.
- **A link** inside a folder is removed while its target stays, on all three systems.
- **`findDirectTempUse()`** reports the calls with their file and line, and nothing from comments or quoted text.
- **Getting the package:** on npm 10, 11 and 12, with no GitHub login, a clean project with the two documented `package.json` lines installs it:
  - with a checkout beside it, the project uses that checkout;
  - without one, it gets a fresh clone of `master`;
  - `temp`, `isolate` and `check` load with both `import` and `require`, and the two runner entries load inside their runners.
- **CI passes** on Windows, macOS and Linux.
- **The README** shows the two `package.json` lines and how to use each entry. It names the limit on tests that run at the same time.

## Open Questions

None.
