import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildInstalledBell, runTestScript } from './test-repository.mjs';

// A checkout with the package hex and its tests. Its bell refuses each command, so check.sh ends at the latest where it
// checks the package as a publish would, which is behind the wiring and the LICENSE.
const packageFiles = {
  ...buildInstalledBell('#!/bin/sh\nexit 1\n'),
  'scripts/none.test.mjs': '',
  LICENSE: 'the license\n',
  'packages/hex/LICENSE': 'the license\n',
  'packages/hex/rattlebell.json': '{}',
  'tests/rattlebell.json': '{"dependencies":{"rattlebell__hex":{"path":"../packages/hex"}}}',
  'tests/src/main.rt': 'fn main() {\n    hex::run();\n}\n',
};

const runCheck = async (caseFiles) =>
{
  const { stderr } = await runTestScript({
    files: { ...packageFiles, ...caseFiles },
    command: ['scripts/check.sh'],
  });

  return stderr;
};

describe('check.sh', () =>
{
  it('takes a package that is wired into the test program', async () =>
  {
    assert.match(await runCheck({}), /step "check packages\/hex as a publish would" failed/u);
  });

  const refusedCases = [
    {
      name: 'a script whose test fails',
      caseFiles: { 'scripts/broken.test.mjs': "throw new Error('broken');\n" },
      message: /step "test the scripts" failed/u,
    },
    {
      name: 'a package the test program does not depend on',
      caseFiles: { 'tests/rattlebell.json': '{}' },
      message: /packages\/hex: tests\/rattlebell\.json has no dependency rattlebell__hex/u,
    },
    {
      name: 'a package whose tests main calls in a comment alone',
      caseFiles: { 'tests/src/main.rt': 'fn main() {\n    // hex::run();\n}\n' },
      message: /packages\/hex: tests\/src\/main\.rt does not call hex::run\(\);/u,
    },
    {
      name: 'a package with another LICENSE than the root',
      caseFiles: { 'packages/hex/LICENSE': 'another license\n' },
      message: /packages\/hex\/LICENSE is missing or differs/u,
    },
    {
      name: 'a bell of another version than package.json pins',
      caseFiles: { 'node_modules/rattlebell/package.json': '{"version":"1.0.0"}' },
      message: /bell 1\.0\.0 is installed, but package\.json pins 1\.1\.0: run pnpm install --frozen-lockfile/u,
    },
  ];

  for (const { name, caseFiles, message } of refusedCases)
  {
    it(`refuses ${name}`, async () =>
    {
      assert.match(await runCheck(caseFiles), message);
    });
  }
});
