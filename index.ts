import * as core from '@actions/core';
import { DefaultArtifactClient } from '@actions/artifact';
import run from './scripts/install-components-from-lane';
import { isValidPOSIXPath } from './utils/validate-posix-path';
import type { PackageManager } from './utils/package-manager-commands';

async function uploadBitLog() {
  try {
    const { getExecOutput } = await import('@actions/exec');
    const output = await getExecOutput('bit', ['globals', '--json'], { silent: true });
    const globals = JSON.parse(output.stdout);
    const logFile = globals['Log file'];
    if (!logFile) return;
    const fs = await import('fs');
    if (!fs.existsSync(logFile)) return;
    const path = await import('path');
    const artifact = new DefaultArtifactClient();
    await artifact.uploadArtifact(
      'bit-debug-log-verify-lane-in-consumer',
      [logFile],
      path.dirname(logFile),
      { retentionDays: 5 }
    );
    core.info(`Uploaded Bit log: ${logFile}`);
  } catch (e) {
    core.warning(`Failed to upload Bit log: ${(e as Error).message}`);
  }
}

const shouldUploadLog = core.getInput('upload-bit-log') === 'true';

async function main() {
  const testCommand: string = core.getInput('test-command') || 'npm test';
  const projectDir: string = core.getInput('project-dir') || './';
  const args = process.env.LOG ? [`--log=${process.env.LOG}`] : [];
  const packageManager =
    (core.getInput('package-manager') as PackageManager) || 'npm';
  const laneId: string = core.getInput('lane-id') || '';
  const branchName: string = core.getInput('branch-name') || laneId;
  const skipPush: boolean =
    core.getInput('skip-push') === 'true' ? true : false;

  const useOverrides: boolean =
    core.getInput('use-overrides') === 'true' ? true : false;

  if (!isValidPOSIXPath(projectDir)) {
    throw new Error('Invalid project directory path');
  }

  if (!laneId) {
    throw new Error('Lane ID is not found');
  }

  if (laneId === 'main') {
    throw new Error('Specify a lane other than "main"!');
  }

  const gitUserName = process.env.GIT_USER_NAME;
  if (!gitUserName) {
    throw new Error('Git user name not found');
  }

  const gitUserEmail = process.env.GIT_USER_EMAIL;
  if (!gitUserEmail) {
    throw new Error('Git user email token not found');
  }

  await run(
    useOverrides,
    testCommand,
    packageManager,
    skipPush,
    laneId,
    branchName,
    gitUserName,
    gitUserEmail,
    projectDir,
    args
  );
}

main()
  .catch((error) => core.setFailed((error as Error).message))
  .finally(async () => {
    if (shouldUploadLog) await uploadBitLog();
  });
