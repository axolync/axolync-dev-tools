# Requirements: Temp folders that always get cleaned up

Source: [seed 01](../../project-seeds/01-p1-temp-folders-that-always-get-cleaned-up/seed.md).

1. **A folder per test.** Before each test, an empty folder is made and its path put in `AXOLYNC_TEST_OUTPUT_DIR`. After the test, pass or fail, the folder is deleted and the variable gets its old value back. Nested tests each get their own, inside the folder of their outer test.
2. **Ready-made for two runners,** `node --test` and Jest. Vitest, and projects with their own setup, use `isolateEachTest()` with their runner's hooks. `prepare(folder)` can add to the folder and set more variables for the test.
3. **A check that it is on.** `assertIsolated()` fails with a clear message when the running test has no folder.
4. **More folders.** `makeTempDir()` returns a new, empty folder. It is made inside the current test's folder when there is one, and is otherwise deleted at the end of the test file or the process.
5. **A folder for one piece of work.** `withTempDir()` deletes its folder after the work succeeds, throws or rejects, and passes on the result or the error.
6. **A chosen place.** Both take `within`. A folder that was moved away is not an error.
7. **Deleting is thorough.**
   - It retries for a short time when a file is locked.
   - It removes a link without touching its target.
   - It fails the test, naming the folder, when a test's folder can't be deleted.
8. **Leftovers of killed runs.** The first time a process makes a folder in a place, folders there that carry this package's marker and are more than 24 hours old are deleted. Nothing else is touched.
9. **Finding bypasses.** `findDirectTempUse()` lists direct uses of Node's own temp-folder functions, with file, line and text. It ignores comments and quoted text.
10. **The package** has no runtime dependencies, supports Node 22 and newer, loads with both `import` and `require`, and has TypeScript declarations.
11. **Getting it** takes two lines in a project's `package.json`, and no account: a checkout beside the project is used when there is one, otherwise a fresh clone of `master`. This works on npm 10, 11 and 12.
12. **CI** runs the tests on Windows, macOS and Linux.
13. **The README** explains how to get the package and use each entry, and names the limit on tests that run at the same time in one process.
