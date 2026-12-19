import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// `pull_request_target` runs a fork pull request's OWN code with this repository's token and write
// permissions, so a stranger's pull request could abuse them. Only `pull_request` is allowed: its
// fork runs get no secrets and a read-only token.
const workflows = new URL('../.github/workflows/', import.meta.url);

test('every workflow pull-request trigger is exactly pull_request', () => {
  const triggers = new Set();
  for (const name of readdirSync(workflows).filter((file) => /\.ya?ml$/u.test(file))) {
    const text = readFileSync(new URL(name, workflows), 'utf8');
    for (const [trigger] of text.matchAll(/\bpull_request(?:_[a-z]+)*\b/gu)) triggers.add(trigger);
  }
  assert.deepEqual([...triggers], ['pull_request']);
});
