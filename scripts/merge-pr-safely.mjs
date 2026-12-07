/**
 * Merge a PR only when the guard finds no reason to refuse.
 * Usage: node scripts/merge-pr-safely.mjs --pr <n> --expect-head <sha>
 *   [--method squash|merge|rebase] [--repo <owner>/<name>] [--dry-run]
 * Authenticates as the caller's own `gh` session or `GH_TOKEN`, and calls only `gh api` REST.
 */
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { REASON, decide, requiredContexts } from './lib/prMergeGuard.js';

const PAGE_SIZE = 100;
const MAX_PAGES = 50;
const METHODS = new Set(['squash', 'merge', 'rebase']);
const VALUE_FLAGS = Object.freeze({
  '--pr': 'pr',
  '--expect-head': 'expectHead',
  '--method': 'method',
  '--repo': 'repo',
});
const execFileAsync = promisify(execFile);

/** The default runner: `gh api` with an explicit method, fields sent as `-f key=value`. */
export async function ghApi(path, { method = 'GET', fields = {} } = {}) {
  const args = ['api', '--method', method, path];
  for (const [key, value] of Object.entries(fields)) args.push('-f', `${key}=${value}`);
  const { stdout } = await execFileAsync('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim() ? JSON.parse(stdout) : null;
}

/** Follow `page=` until a page holds fewer than `PAGE_SIZE` items. */
async function fetchAllPages(gh, path, pick) {
  const items = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const batch =
      pick(
        await gh(`${path}${path.includes('?') ? '&' : '?'}per_page=${PAGE_SIZE}&page=${page}`)
      ) ?? [];
    items.push(...batch);
    if (batch.length < PAGE_SIZE) return items;
  }
  throw new Error(`${path}: more than ${MAX_PAGES} pages`);
}

/** Read everything `decide` needs for one PR at `expectHead`. */
export async function fetchState(gh, { repo, pr: number, expectHead }) {
  const base = `repos/${repo}`;
  const pr = await gh(`${base}/pulls/${number}`);
  const baseRef = encodeURIComponent(pr.base.ref);
  const commit = `${base}/commits/${expectHead}`;
  const [compare, checkRuns, statuses, rules] = await Promise.all([
    gh(`${base}/compare/${baseRef}...${expectHead}`),
    fetchAllPages(gh, `${commit}/check-runs?filter=latest`, (page) => page?.check_runs),
    fetchAllPages(gh, `${commit}/statuses`, (page) => page),
    fetchAllPages(gh, `${base}/rules/branches/${baseRef}`, (page) => page),
  ]);
  return { pr, compare, checkRuns, statuses, required: requiredContexts(rules) };
}

function parseArgs(argv) {
  const options = { method: 'squash', repo: '{owner}/{repo}', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run') {
      options.dryRun = true;
    } else if (Object.hasOwn(VALUE_FLAGS, flag)) {
      i += 1;
      options[VALUE_FLAGS[flag]] = argv[i];
    } else {
      throw new Error(`unknown argument ${flag}`);
    }
  }
  return options;
}

function usageError(options) {
  if (!options.expectHead) return 'missing --expect-head <sha>';
  if (!/^\d+$/.test(options.pr ?? '')) return 'missing or invalid --pr <number>';
  if (!METHODS.has(options.method)) return `invalid --method ${options.method}`;
  return null;
}

function report({ log, onRefuse }, number, reasons) {
  onRefuse(reasons);
  log(`merge-pr-safely: refuse #${number}`);
  for (const reason of reasons) log(`  - ${reason.code}: ${reason.detail ?? ''}`);
}

/**
 * Run the guard; resolves the exit code (0 merged or dry-run clear, 1 refused, 2 usage).
 * `onRefuse` receives the refusal's `{ code, detail }` reasons, the structured form of the report.
 */
export async function run(argv, { gh = ghApi, log = console.log, onRefuse = () => {} } = {}) {
  const out = { log, onRefuse };
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    log(`merge-pr-safely: ${error.message}`);
    return 2;
  }
  const usage = usageError(options);
  if (usage) {
    const code = options.expectHead ? REASON.usage : REASON.missingExpectHead;
    report(out, options.pr, [{ code, detail: usage }]);
    return 2;
  }
  const { pr: number, expectHead, method, repo } = options;
  try {
    const decision = decide({ ...(await fetchState(gh, options)), expectHead });
    if (!decision.ok) {
      report(out, number, decision.reasons);
      return 1;
    }
    if (options.dryRun) {
      log(`merge-pr-safely: clear to ${method}-merge #${number} at ${expectHead} (dry run)`);
      return 0;
    }
    await gh(`repos/${repo}/pulls/${number}/merge`, {
      method: 'PUT',
      fields: { sha: expectHead, merge_method: method },
    });
    log(`merge-pr-safely: merged #${number} at ${expectHead} (${method})`);
    return 0;
  } catch (error) {
    report(out, number, [{ code: REASON.ghError, detail: error.message }]);
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = await run(process.argv.slice(2));
}
