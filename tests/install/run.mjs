// Proves that a project with only the two documented package.json lines gets this package, on
// every supported npm, with no GitHub login. It needs the network.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withTempDir } from 'axolync-dev-tools/temp';
import { repoRoot } from '../support/run-node.mjs';

const NPM_VERSIONS = ['10', '11.10.0', '11.21.3', '12'];

const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8');
const documented = JSON.parse(/```json\n(\{[\s\S]*?"preinstall"[\s\S]*?\n\})\n```/u.exec(readme)[1]);

const USE_EVERY_ENTRY = `
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const entry of ['temp', 'isolate', 'check']) {
  const name = 'axolync-dev-tools/' + entry;
  const exported = Object.keys(require(name));
  if (exported.length === 0 || exported.some((key) => typeof require(name)[key] !== 'function')) throw new Error(name);
  const imported = await import(name);
  if (exported.some((key) => imported[key] !== require(name)[key])) throw new Error('import differs: ' + name);
}
// Some tools read the package.json of every dependency.
if (require('axolync-dev-tools/package.json').name !== 'axolync-dev-tools') throw new Error('package.json');
`;
const ISOLATED_TEST = `import test from 'node:test';
import { assertIsolated } from 'axolync-dev-tools/isolate';
test('every test has its own temp folder', assertIsolated);`;

for (const version of NPM_VERSIONS) {
  withTempDir((folder) => {
    const project = join(folder, 'project');
    const checkout = join(folder, 'axolync-dev-tools');
    const home = join(folder, 'home');
    for (const made of [project, checkout, home]) mkdirSync(made);
    const env = {
      ...process.env,
      HOME: home, USERPROFILE: home, npm_config_userconfig: join(home, 'npmrc'),
      GH_TOKEN: '', GITHUB_TOKEN: '', SSH_AUTH_SOCK: '',
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(home, 'none'), GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'false',
      AXOLYNC_TEST_OUTPUT_DIR: undefined,
    };
    const run = (command) => execSync(command, { cwd: project, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const npm = (command) => run(`npx --yes npm@${version} ${command} --no-fund --no-audit`);

    for (const part of ['package.json', 'src']) cpSync(join(repoRoot, part), join(checkout, part), { recursive: true });
    writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'project', private: true, type: 'module', ...documented }));
    writeFileSync(join(project, 'use.mjs'), USE_EVERY_ENTRY);
    writeFileSync(join(project, 'isolated.test.mjs'), ISOLATED_TEST);

    npm('install');
    npm('ci');
    run('node use.mjs');
    run('node --test --import axolync-dev-tools/isolate/node-test');
    const own = JSON.parse(readFileSync(join(checkout, 'package.json'), 'utf8'));
    writeFileSync(join(checkout, 'package.json'), JSON.stringify({ ...own, version: '9.9.9', devDependencies: {} }));
    npm('ci');
    run('node use.mjs');
    assert.ok(existsSync(join(checkout, 'src', 'temp.cjs')), 'npm leaves the checkout alone');

    withTempDir((elsewhere) => {
      const alone = join(elsewhere, 'project');
      mkdirSync(alone);
      for (const file of ['package.json', 'package-lock.json']) cpSync(join(project, file), join(alone, file));
      execSync(`npx --yes npm@${version} ci --no-fund --no-audit`, { cwd: alone, env, stdio: ['ignore', 'pipe', 'pipe'] });
      assert.equal(execSync('git rev-parse --abbrev-ref HEAD', { cwd: join(elsewhere, 'axolync-dev-tools'), env, encoding: 'utf8' }).trim(), 'master');
      assert.ok(existsSync(join(alone, 'node_modules', 'axolync-dev-tools', 'package.json')), 'the link leads to the clone');
    }, { label: 'without-checkout' });
    console.log(`npm ${npm('--version').trim().split('\n').at(-1)}: uses the checkout beside the project, and clones master without one`);
  }, { label: 'install' });
}
