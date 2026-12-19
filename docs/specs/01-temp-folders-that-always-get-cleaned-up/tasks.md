# Tasks: Temp folders that always get cleaned up

- [x] 1. Make, name, delete and sweep temp folders: `src/lib/folders.cjs`, and `makeTempDir` and `withTempDir` in `src/temp.cjs`.
- [x] 2. Give every test its own folder: `isolateEachTest` and `assertIsolated`, and the entries for `node --test` and Jest. Prove them with the real `node --test`, Vitest and Jest.
- [x] 3. Find code that bypasses the helpers: `findDirectTempUse` in `src/check.cjs`.
- [x] 4. Add the TypeScript declarations, and prove how a project gets the package on npm 10, 11 and 12 (`npm run test:install`).
- [ ] 5. Run CI on Windows, macOS and Linux, and write the README.
- [ ] 6. Verify, and record the results in `docs/specs/01-temp-folders-that-always-get-cleaned-up/verification.md`.
