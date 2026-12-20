# Verification: Temp folders that always get cleaned up

Run on 2026-12-19.

| Check | Result |
| --- | --- |
| `npm test` on Windows, Node 22.24 and 24 | 37 of 37 pass |
| CI on Windows, macOS and Linux | passes ([pull request 1](https://github.com/axolync/axolync-dev-tools/pull/1)) |
| `npm run test:install`, on npm 10.9.11, 11.10.0, 11.21.3 and 12.2.3, with no GitHub login | passes; also in CI on Linux |

**What the tests cover, by acceptance criterion:**

| Criterion | Tests |
| --- | --- |
| A folder per test, with the real `node --test`, Vitest and Jest | `tests/runners.test.mjs`: a fresh folder for each test, also after a failing one; everything gone afterwards, also after a killed inner run; the variable back to its old value. Nested tests with `node --test` |
| `prepare`, `assertIsolated()`, a folder that can't be deleted | `tests/isolate.test.mjs` |
| `makeTempDir()` after a normal end, `process.exit` and an uncaught error; inside a test; from a program that a test starts | `tests/temp.test.mjs`, `tests/runners.test.mjs` |
| `within`, and a folder that was moved away | `tests/temp.test.mjs` |
| `withTempDir()` after success, a throw and a rejection | `tests/temp.test.mjs` |
| Leftovers: only marked folders older than 24 hours, in the same place | `tests/temp.test.mjs` |
| Links, read-only files | `tests/temp.test.mjs` |
| `findDirectTempUse()` | `tests/check.test.mjs` |
| `import` and `require`, and the TypeScript declarations | `tests/install/run.mjs`, `tests/types.test.mjs` |

**Found on the way:** Jest gives tests a copy of the environment. A program that a Jest test starts sees the test's folder only when the test passes `env: process.env`. The README says so.
