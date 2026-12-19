import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const repoRoot = join(import.meta.dirname, '..', '..');
export const sourceUrl = (file) => pathToFileURL(join(repoRoot, 'src', file)).href;

/** The variables that make `folder` the operating system's temp folder for a child process. */
export const systemTempIs = (folder) => ({ TEMP: folder, TMP: folder, TMPDIR: folder });

/** Run a module's source text in its own Node process, with `systemTemp` as its temp folder. */
export function runNode(source, { systemTemp, env = {}, cwd = repoRoot, args = [] }) {
  mkdirSync(systemTemp, { recursive: true });
  const result = spawnSync(process.execPath, ['--input-type=module', ...args, '-e', source], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, AXOLYNC_TEST_OUTPUT_DIR: undefined, NODE_TEST_CONTEXT: undefined, ...systemTempIs(systemTemp), ...env },
  });
  return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
}
