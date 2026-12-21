/**
 * The capture workflow's carry commands: `plan` decides which required frames render and which
 * carry forward from the pull request's previous publication, and `fetch` downloads the carried
 * frames. Anything that cannot establish a carry plans none; anything that cannot fetch one fails.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';

import {
  PUBLICATION_RECORD,
  carryOutputs,
  parsePublicationRecord,
  planCarry,
  previousPublicationHead,
} from './viewLabCarry.js';

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');

const splitIds = (text) =>
  String(text ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

/** Where one PR head's published objects live, over the public bucket URL. */
const headUrl = ({ baseUrl, prefix }, prNumber, head) => `${baseUrl}/${prefix}/${prNumber}/${head}`;

/** A path argument resolved inside the working directory; anything that escapes it is refused. */
export function workspacePath(file, root = process.cwd()) {
  const resolved = resolve(root, String(file ?? ''));
  const inside = relative(root, resolved);
  if (file == null || inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
    throw new Error(`Path outside the working directory: ${file}`);
  }
  return resolved;
}

const CASE_ID = /^[a-z0-9][a-z0-9-]*$/;

function defaultGit(args) {
  const result = spawnSync('git', args, { encoding: 'utf8' }); // NOSONAR S4036 — git-from-PATH is the intended dev-tool contract
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** The paths changed between the rendered commit and the checkout, or null when git cannot say. */
function changedSince(rendered, git) {
  if (git(['fetch', '--depth=1', '--no-tags', 'origin', rendered]).status !== 0) return null;
  // `--no-renames`, so a rename lists the path it left as well as the one it reached.
  const diff = git(['diff', '--no-renames', '--name-only', rendered, 'HEAD']);
  return diff.status === 0 ? diff.stdout.split('\n').filter(Boolean) : null;
}

/** The previous publication's record, or null with the reason no carry is possible. */
async function readPublication({ body, prNumber, s3, request }) {
  const head = previousPublicationHead(body, prNumber);
  if (!head) return { reason: 'the managed block carries no single published head' };
  try {
    const response = await request(`${headUrl(s3, prNumber, head)}/${PUBLICATION_RECORD}`);
    const record = response.ok ? parsePublicationRecord(await response.text(), head) : null;
    return record ? { record } : { reason: `no readable ${PUBLICATION_RECORD} for ${head}` };
  } catch (error) {
    return { reason: `${PUBLICATION_RECORD} for ${head} could not be read: ${error.message}` };
  }
}

/** Whether every carried frame is still published, by a HEAD request each. */
async function framesStillPublished(plan, { prNumber, s3, request }) {
  for (const id of plan.carry) {
    try {
      const response = await request(`${headUrl(s3, prNumber, plan.from)}/${id}.png`, {
        method: 'HEAD',
      });
      if (!response.ok) return false;
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * The carry plan for one capture. Every step that cannot establish the carry falls back to
 * rendering every required case, and says why through `log`.
 */
export async function planFromPullRequest({
  prNumber,
  body = '',
  required = [],
  selected = [],
  render = false,
  library = '',
  s3,
  request = globalThis.fetch,
  git = defaultGit,
  log = console.log,
}) {
  const base = { selected, required, render, library };
  if (!render || required.length === 0) return planCarry(base);
  const { plan, reason } = await establishCarry(base, { body, prNumber, s3, request, git }).catch(
    (error) => ({ reason: error.message })
  );
  if (plan) {
    log(
      `Carrying ${plan.carry.length} frame(s) from ${plan.from}; rendering ${plan.rerender.length}.`
    );
    return plan;
  }
  log(`No frame carries forward: ${reason}.`);
  return planCarry(base);
}

/** A plan that carries at least one frame, or the reason there is none. */
async function establishCarry(base, { body, prNumber, s3, request, git }) {
  const { record, reason } = await readPublication({ body, prNumber, s3, request });
  if (!record) return { reason };
  const delta = changedSince(record.rendered, git);
  if (!delta) return { reason: `the rendered commit ${record.rendered} could not be compared` };
  const plan = planCarry({ ...base, publication: record, delta });
  if (plan.carry.length === 0)
    return { reason: 'a changed path can change a frame, or none overlaps' };
  if (!(await framesStillPublished(plan, { prNumber, s3, request }))) {
    return { reason: 'a carried frame is no longer published' };
  }
  return { plan };
}

/**
 * Download every carried frame into `outputDir` and write the provenance `recordFile` publish
 * reads. Throws on any frame it cannot fetch, so a capture never publishes a smaller set.
 */
export async function fetchCarried({
  prNumber,
  from,
  cases,
  outputDir,
  recordFile,
  s3,
  request = globalThis.fetch,
}) {
  if (!/^[0-9a-f]{40}$/.test(from ?? '')) throw new Error(`Invalid carried head: ${from}`);
  const response = await request(`${headUrl(s3, prNumber, from)}/${PUBLICATION_RECORD}`);
  const record = response.ok ? parsePublicationRecord(await response.text(), from) : null;
  if (!record) throw new Error(`no readable ${PUBLICATION_RECORD} for ${from}`);
  const invalid = cases.filter((id) => !CASE_ID.test(id));
  if (invalid.length > 0) throw new Error(`Invalid case id: ${invalid.join(', ')}`);
  const missing = cases.filter((id) => !record.cases.includes(id));
  if (missing.length > 0) throw new Error(`${from} never published ${missing.join(', ')}`);

  mkdirSync(outputDir, { recursive: true });
  for (const id of cases) {
    const target = join(outputDir, `${id}.png`);
    if (existsSync(target)) throw new Error(`${id} was both rendered and carried`);
    const frame = await request(`${headUrl(s3, prNumber, from)}/${id}.png`);
    const bytes = frame.ok ? Buffer.from(await frame.arrayBuffer()) : null;
    if (!bytes?.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
      throw new Error(`could not fetch the carried frame ${id} (${frame.status})`);
    }
    writeFileSync(target, bytes);
  }
  const runs = Object.fromEntries(cases.map((id) => [id, record.runs[id]]));
  writeFileSync(recordFile, `${JSON.stringify({ from, cases, runs }, null, 2)}\n`);
  return { from, cases, runs };
}

function writeOutputs(outputs) {
  const lines = Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''));
  else process.stdout.write(lines.join(''));
}

const OPTIONS = Object.freeze({
  pr: { type: 'string' },
  'body-file': { type: 'string' },
  required: { type: 'string', default: '' },
  selected: { type: 'string', default: '' },
  render: { type: 'string', default: 'false' },
  library: { type: 'string', default: '' },
  from: { type: 'string' },
  cases: { type: 'string', default: '' },
  'output-dir': { type: 'string' },
  record: { type: 'string' },
});

/**
 * Run one command; `deps.s3` is the bucket's `{ baseUrl, prefix }`, `deps.root` the directory every
 * path argument must stay inside, and the rest replaces I/O.
 */
export async function runCarryCommand(argv, { s3, root = process.cwd(), ...deps }) {
  const { positionals, values } = parseArgs({
    args: argv,
    options: OPTIONS,
    allowPositionals: true,
  });
  if (!/^\d+$/.test(values.pr ?? '')) throw new Error(`Invalid PR number: ${values.pr}`);
  if (positionals[0] === 'plan') {
    const bodyFile = values['body-file'] ? workspacePath(values['body-file'], root) : undefined;
    const plan = await planFromPullRequest({
      ...deps,
      prNumber: values.pr,
      body: bodyFile && existsSync(bodyFile) ? readFileSync(bodyFile, 'utf8') : '',
      required: splitIds(values.required),
      selected: splitIds(values.selected),
      render: values.render === 'true',
      library: values.library,
      s3,
    });
    (deps.writeOutputs ?? writeOutputs)(carryOutputs(plan));
    return;
  }
  if (positionals[0] === 'fetch') {
    const result = await fetchCarried({
      ...deps,
      prNumber: values.pr,
      from: values.from,
      cases: splitIds(values.cases),
      outputDir: workspacePath(values['output-dir'], root),
      recordFile: workspacePath(values.record, root),
      s3,
    });
    console.log(`Fetched ${result.cases.length} carried frame(s) from ${result.from}.`);
    return;
  }
  throw new Error(`Unknown command: ${positionals[0] ?? '(none)'}`);
}
