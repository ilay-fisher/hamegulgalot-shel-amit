// Ported from the portfolio: runs the two viewport projects in parallel, then `gl-heavy` alone with one
// worker (Playwright's worker count is global). Extra arguments go to both runs.
import { spawnSync } from 'node:child_process';

const extra = process.argv.slice(2);
const run = (args) =>
  spawnSync('npx', ['playwright', 'test', ...args, ...extra], { stdio: 'inherit', env: process.env })
    .status ?? 1;

const first = run(['--project=desktop', '--project=mobile']);
const second = run(['--project=gl-heavy', '--workers=1', '--pass-with-no-tests']);
process.exit(first || second);
