import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeTempDir } from 'axolync-dev-tools/temp';
import { repoRoot } from './support/run-node.mjs';

const USES = `import { afterEach, beforeEach } from 'node:test';
import { findDirectTempUse } from 'axolync-dev-tools/check';
import { assertIsolated, isolateEachTest } from 'axolync-dev-tools/isolate';
import 'axolync-dev-tools/isolate/node-test';
import 'axolync-dev-tools/isolate/jest';
import { makeTempDir, withTempDir } from 'axolync-dev-tools/temp';

const folder: string = makeTempDir({ label: 'x', within: '.' });
const size: number = withTempDir((made) => made.length);
const later: Promise<string> = withTempDir(async (made) => made);
isolateEachTest({ beforeEach, afterEach }, { prepare: (made) => ({ OUTPUT: made }) });
isolateEachTest({ beforeEach, afterEach }, { prepare() {} });
const line: number | undefined = findDirectTempUse([folder])[0]?.line;
assertIsolated();
// @ts-expect-error the place must be a path
makeTempDir({ within: 1 });
// @ts-expect-error both hooks are needed
isolateEachTest({ beforeEach });
export { later, line, size };
`;

for (const resolution of ['bundler', 'nodenext']) {
  test(`the declarations fit every entry, with ${resolution} resolution`, () => {
    const project = makeTempDir();
    mkdirSync(join(project, 'node_modules', '@types'), { recursive: true });
    symlinkSync(repoRoot, join(project, 'node_modules', 'axolync-dev-tools'), 'junction');
    symlinkSync(join(repoRoot, 'node_modules', '@types', 'node'), join(project, 'node_modules', '@types', 'node'), 'junction');
    writeFileSync(join(project, 'package.json'), '{"type":"module"}');
    writeFileSync(join(project, 'uses.ts'), USES);
    writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, target: 'es2022', types: ['node'], moduleResolution: resolution, module: resolution === 'bundler' ? 'esnext' : 'nodenext' },
      files: ['uses.ts'],
    }));
    const run = spawnSync(process.execPath, [join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', project], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  });
}
