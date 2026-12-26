import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildInstalledBell, runTestScript } from './test-repository.mjs';

// Prints the folder it runs in and what it is asked for, then does what the file named after the command there says.
const BELL_SCRIPT = '#!/bin/sh\necho "${PWD##*/}: bell $*"\n[ ! -f "$1" ] || . "./$1"\n';

const checkVerifiedBuild = (caseFiles, scriptArguments = []) =>
{
  return runTestScript({
    files: { ...buildInstalledBell(BELL_SCRIPT), 'tests/src/main.rt': '', ...caseFiles },
    command: ['scripts/check-verified-build.sh', ...scriptArguments],
  });
};

describe('check-verified-build.sh', () =>
{
  it('installs and checks the test program, and hands its arguments to the check', async () =>
  {
    const run = await checkVerifiedBuild({}, ['--timeout', '1800']);

    assert.deepEqual(run, {
      status: 0,
      stdout: 'tests: bell install --frozen-lockfile\ntests: bell check --timeout 1800\n',
      stderr: '',
    });
  });

  it('exits with the status of the check', async () =>
  {
    const { status } = await checkVerifiedBuild({ 'tests/check': 'exit 3\n' });

    assert.equal(status, 3);
  });

  it('checks nothing behind an install that failed', async () =>
  {
    const { status, stdout } = await checkVerifiedBuild({ 'tests/install': 'exit 1\n' });

    assert.equal(status, 1);
    assert.equal(stdout, 'tests: bell install --frozen-lockfile\n');
  });
});
