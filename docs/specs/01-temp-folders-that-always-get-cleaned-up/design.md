# Design: Temp folders that always get cleaned up

## Files

| File | Purpose |
| --- | --- |
| `src/lib/folders.cjs` | making, naming, deleting and sweeping folders; not exported |
| `src/temp.cjs` | `makeTempDir`, `withTempDir` |
| `src/isolate.cjs` | `isolateEachTest`, `assertIsolated` |
| `src/isolate/node-test.cjs` | `isolateEachTest` with the hooks of `node:test` |
| `src/isolate/jest.cjs` | `isolateEachTest` with Jest's global hooks |
| `src/check.cjs` | `findDirectTempUse` |
| `src/*.d.cts` | TypeScript declarations |

`package.json` exports `./temp`, `./isolate`, `./isolate/node-test`, `./isolate/jest` and `./check`, each with its declarations. Every file is CommonJS: `import` finds the names in `module.exports = { … }`, and Jest can `require` them.

## Names and places

- **A name** is `<label>.tmp-<time>-<random>`.
  - Inside a test's folder the default label is `temp`, to keep paths on Windows short.
  - The label is cut to 40 characters, with anything but letters, digits, `.`, `_` and `-` replaced.
  - The time is in seconds, in base 36, which keeps paths short on Windows.
  - `fs.mkdtempSync` adds the six random characters.
- **The marker** is `.tmp-<time>-<random>` at the end of a name. The sweep only looks at folders with it.
- **The default place** is `axolync-dev-tools` inside `os.tmpdir()`, passed through `fs.realpathSync.native`. That resolves links and short Windows names. A process looks it up once, so a test that points `TEMP` elsewhere doesn't move it.
- **`within`** becomes an absolute path and is created when missing. Links in it are left alone, so a caller can compare paths with its own.

## Deleting

- `fs.rmSync` with `recursive`, `force`, 10 retries and a growing wait. It removes links without following them.
- A failure becomes an error that names the folder and keeps the original error as its `cause`.
- **The sweep** runs once per place and process, before the first folder there is made. It skips what it can't delete.
- **Folders made outside a test** are kept in one set on `globalThis`, so every copy of the module in a process shares it. They are deleted:
  - by the end-of-file hook, when `isolateEachTest` was given one;
  - otherwise by one `exit` listener. There, a failure is printed, because an exiting process can't throw usefully.

## Isolation

- `isolateEachTest({ beforeEach, afterEach, afterAll }, { prepare, label })` keeps a stack, with the folder and the old values of the variables it set. Each test pushes one entry and pops it, so nested tests restore their outer test's values.
- A test that runs inside another test gets its folder inside that test's folder. This includes a run that the outer test starts as a program of its own. When that run is killed, its folder still goes with the outer test.
- `afterAll` is optional. `node:test` passes its `after`, Jest its `afterAll`.
- `prepare` is called after the folder exists and the variable is set. It runs synchronously. The variables it returns are restored like the main one.
- The variables are restored before the folder is deleted, so a failed deletion can't leak into the next test.

## The check

- A small scanner blanks comments, strings, template text and regular expressions, and keeps line numbers and the code inside `${…}`.
- On what is left, it reports calls of `tmpdir`, `mkdtemp`, `mkdtempSync`, `mkdtempDisposable` and `mkdtempDisposableSync`, and imports or destructuring that rename them.
- Given a folder, it reads `.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`, `.jsx` and `.tsx` files in it, and skips `node_modules` and names that start with a dot.

## Getting the package

A project adds two lines to `package.json`:

```json
"scripts": {
  "preinstall": "node -e \"require('fs').existsSync('../axolync-dev-tools')||require('child_process').execSync('git clone -q --depth 1 https://github.com/axolync/axolync-dev-tools ../axolync-dev-tools',{stdio:'inherit'})\""
},
"devDependencies": { "axolync-dev-tools": "file:../axolync-dev-tools" }
```

npm makes the link first and runs `preinstall` after it, so the clone fills a link that already points there. This was tested on npm 10.9, 11.10, 11.21 and 12.2.

## Tests

- `tests/*.test.mjs` run with `node --test --import axolync-dev-tools/isolate/node-test`, so the package tests itself.
- **Runner tests** make a small project in a temp folder, link this package and the runner into it, and run the real runner there. Vitest and Jest are dev dependencies for this.
- **`npm run test:install`** runs the two `package.json` lines on npm 10, 11 and 12, with and without a checkout beside the project. It needs the network, so it is its own command and its own CI job.
- **CI:** the `test` job runs on Windows, macOS and Linux. The `install` job runs on Linux.
