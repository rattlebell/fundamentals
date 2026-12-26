import { execFileSync, spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { devNull, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// Git takes its repository from a variable such as GIT_DIR before the folder it runs in, so a test passes on none
// of the git variables of its own process, and sets the identity of no person and no configuration of the machine.
// node --test runs no test where it inherits NODE_TEST_CONTEXT from another one.
const isInherited = ([name]) => !name.startsWith('GIT_') && name !== 'NODE_TEST_CONTEXT';

const testEnvironment = {
  ...Object.fromEntries(Object.entries(process.env).filter(isInherited)),
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
};

export const runGit = (repositoryFolder, gitArguments) =>
{
  return execFileSync('git', gitArguments, {
    cwd: repositoryFolder,
    encoding: 'utf8',
    env: testEnvironment,
    stdio: 'pipe',
  });
};

// Hands the folder of a new repository with the branch main to the test, returns what the test does, and deletes the
// folder after it. The name of the folder holds a space and the marks of a glob, which a checkout may hold too.
export const withTestRepository = async (testRepository) =>
{
  const repositoryFolder = await mkdtemp(join(tmpdir(), 'fundamentals [1] test-'));

  try
  {
    runGit(repositoryFolder, ['init', '--quiet', '--initial-branch=main']);

    return await testRepository(repositoryFolder);
  }
  finally
  {
    await rm(repositoryFolder, { recursive: true, force: true });
  }
};

// The files of a bell that package.json pins, as pnpm installs it, whose command is the script.
export const buildInstalledBell = (bellScript) =>
{
  return {
    'package.json': '{"devDependencies":{"rattlebell":"1.1.0"}}',
    'node_modules/.bin/bell': bellScript,
    'node_modules/rattlebell/package.json': '{"version":"1.1.0"}',
  };
};

// Without the tests of the scripts, which check.sh would run.
const copyScripts = (repositoryFolder) =>
{
  return cp(import.meta.dirname, join(repositoryFolder, 'scripts'), {
    recursive: true,
    filter: (path) => !path.endsWith('.test.mjs'),
  });
};

// A test can run each file, since some stand in for a program.
const writeTestFiles = async (repositoryFolder, files) =>
{
  for (const [path, content] of Object.entries(files))
  {
    const filePath = join(repositoryFolder, path);

    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content, { mode: 0o755 });
  }
};

// Runs a script in a new repository that holds the scripts and the files, each under its path, and gives its status and
// what it printed.
export const runTestScript = ({ files, command, environment = {}, prepareRepository = () => {} }) =>
{
  return withTestRepository(async (repositoryFolder) =>
  {
    await copyScripts(repositoryFolder);
    await writeTestFiles(repositoryFolder, files);
    await prepareRepository(repositoryFolder);

    const [script, ...scriptArguments] = command;
    const { status, stdout, stderr } = spawnSync(script, scriptArguments, {
      cwd: repositoryFolder,
      encoding: 'utf8',
      env: { ...testEnvironment, ...environment },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    return { status: status, stdout: stdout, stderr: stderr };
  });
};
