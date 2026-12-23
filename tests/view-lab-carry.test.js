import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { describe, it } from 'node:test';

import {
  LAB_TEST_IMPORTS,
  PUBLICATION_RECORD,
  carriedFramesNote,
  carryOutputs,
  isNonRenderPath,
  parsePublicationRecord,
  planCarry,
  previousPublicationHead,
  serializePublicationRecord,
} from '../scripts/lib/viewLabCarry.js';
import {
  fetchCarried,
  planFromPullRequest,
  runCarryCommand,
  workspacePath,
} from '../scripts/lib/viewLabCarryCommand.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { seededRandom } from './helpers/worldScopeCorpus.js';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const PR = '4242';
const PREVIOUS = 'a'.repeat(40);
const RENDERED = 'b'.repeat(40);
const S3 = { baseUrl: 'https://bucket.example.test', prefix: 'pr-screenshots' };
const RUN = 'https://github.com/owner/repo/actions/runs/7';
const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');

const NON_RENDER = [
  'docs/guide/crafting.md',
  'openspec/specs/agentic-workflow/spec.md',
  '.agents/skills/x/SKILL.md',
  '.claude/hooks/session-start.sh',
  'src/ui/README.md',
  'tests/recipe-engine.test.js',
  'tests/helpers/sourceScan.js',
];
const RENDER = [
  'docs/img/fabricate-logo.jpg',
  'docs/_config.yml',
  'src/ui/svelte/apps/manager/RecipeEditView.svelte',
  'src/systems/recipeEngine.js',
  'styles/fabricate-core.css',
  'lang/en.json',
  'scripts/lib/viewLabCases.js',
  'tests/view-lab/world/labActors.js',
  '.github/workflows/pr-screenshots.yml',
  'docker-compose.foundry.yml',
  'package-lock.json',
  ...LAB_TEST_IMPORTS,
];

const pick = (random, list) => list[Math.floor(random() * list.length)];
const subset = (random, list) => list.filter(() => random() < 0.5);
const IDS = Array.from({ length: 12 }, (_, index) => `case-${index}`);

describe('which changed paths permit a carry', () => {
  it('admits markdown, specifications, guidance and non-lab tests, and nothing else', () => {
    for (const path of NON_RENDER) assert.equal(isNonRenderPath(path), true, path);
    for (const path of RENDER) assert.equal(isNonRenderPath(path), false, path);
  });

  it('carries nothing when any changed path is outside the allowlist', () => {
    const random = seededRandom(11);
    for (let round = 0; round < 300; round += 1) {
      const delta = [...subset(random, NON_RENDER), pick(random, RENDER)];
      const plan = planCarry({
        selected: IDS,
        required: IDS,
        render: true,
        publication: { head: PREVIOUS, cases: IDS },
        delta: delta.sort(() => random() - 0.5),
      });
      assert.deepEqual(plan.carry, [], JSON.stringify(delta));
      assert.deepEqual(plan.rerender, IDS);
    }
  });

  it('names every test file the lab imports, so none of them can carry a frame', () => {
    const imported = labImportTargets();
    assert.ok(imported.size > 50, 'the lab import scan found too little to be real');
    for (const file of imported) assert.equal(isNonRenderPath(file), false, file);
    for (const file of LAB_TEST_IMPORTS) assert.ok(imported.has(file), `${file} is not imported`);
  });

  it('names no path the lab or its cases read as one that cannot change a frame', () => {
    const labTests = [...labImportTargets()].filter(
      (file) => file.startsWith('tests/') && /\.(?:m?js|svelte)$/.test(file)
    );
    const sources = [
      ...listFiles('tests/view-lab'),
      ...listFiles('scripts/lib/view-lab-cases'),
      ...labTests,
    ].filter((file) => /\.(?:m?js|svelte|html)$/.test(file) && existsSync(join(ROOT, file)));
    const topLevel = new Set(
      readdirSync(ROOT, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !['.git', 'node_modules'].includes(entry.name))
        .map((entry) => entry.name)
    );
    const named = new Set();
    for (const file of sources) {
      const source = readFileSync(join(ROOT, file), 'utf8');
      for (const [, path] of source.matchAll(/['"](?:\.?\/)?([\w.-]+\/[^'"\s]*)['"]/g)) {
        if (topLevel.has(path.split('/', 1)[0])) named.add(path);
      }
    }
    assert.ok(named.size >= 3, 'the path-literal scan found too little to be real');
    for (const path of named) assert.equal(isNonRenderPath(path), false, path);
  });
});

describe('the carry plan', () => {
  it('partitions the required cases, carrying only what the publication holds', () => {
    const random = seededRandom(23);
    for (let round = 0; round < 400; round += 1) {
      const required = subset(random, IDS);
      const cases = subset(random, IDS);
      const delta = subset(random, NON_RENDER);
      const library = random() < 0.3 ? 'coverage' : '';
      const plan = planCarry({
        selected: IDS,
        required,
        render: true,
        library,
        publication: { head: PREVIOUS, cases },
        delta,
      });
      const row = JSON.stringify({ required, cases, delta });
      assert.deepEqual(
        [...plan.carry, ...plan.rerender].sort(byCodePoint),
        [...required].sort(byCodePoint),
        row
      );
      assert.ok(
        plan.carry.every((id) => !plan.rerender.includes(id)),
        row
      );
      assert.ok(
        plan.carry.every((id) => cases.includes(id)),
        row
      );
      assert.equal(plan.from, plan.carry.length > 0 ? PREVIOUS : '', row);
      assert.equal(
        plan.verify,
        library !== '' || plan.rerender.length > 0 || plan.carry.length === 0
      );
    }
  });

  it('carries nothing without a publication, a delta or a render, and verifies any selection', () => {
    const base = { selected: IDS, required: IDS, render: true };
    const publication = { head: PREVIOUS, cases: IDS };
    for (const plan of [
      planCarry({ ...base, delta: [] }),
      planCarry({ ...base, publication, delta: null }),
    ]) {
      assert.deepEqual(plan, { rerender: IDS, carry: [], from: '', verify: true });
    }
    const unrendered = planCarry({ ...base, render: false, publication, delta: [] });
    assert.deepEqual(unrendered, { rerender: [], carry: [], from: '', verify: true });
    assert.equal(planCarry({ required: [], render: true }).verify, false);
  });

  it('is selected exactly when it verifies or carries, which the gate reads as a capture', () => {
    for (const selected of [[], IDS]) {
      for (const library of ['', 'coverage']) {
        for (const publication of [null, { head: PREVIOUS, cases: IDS }]) {
          const plan = planCarry({
            selected,
            required: selected,
            render: true,
            library,
            publication,
            delta: [],
          });
          const outputs = carryOutputs(plan);
          const due = selected.length > 0 || library !== '';
          assert.equal(outputs.verify === 'true' || outputs.carry !== '', due);
        }
      }
    }
  });
});

describe('the publication record and the head it is read for', () => {
  const record = { head: PREVIOUS, rendered: RENDERED, cases: ['case-1', 'case-2'] };

  it('round-trips, keeping only https run links', () => {
    const runs = { 'case-1': RUN, 'case-2': 'javascript:alert(1)' };
    const text = serializePublicationRecord({ ...record, runs });
    assert.deepEqual(parsePublicationRecord(text, PREVIOUS), {
      ...record,
      runs: { 'case-1': RUN, 'case-2': null },
    });
  });

  it('refuses an unreadable record, another head, or a malformed commit or case', () => {
    const variants = [
      'not json',
      'null',
      JSON.stringify({ ...record, head: RENDERED }),
      JSON.stringify({ ...record, rendered: 'HEAD' }),
      JSON.stringify({ ...record, cases: ['../escape'] }),
      JSON.stringify({ ...record, cases: 'case-1' }),
    ];
    for (const text of variants) assert.equal(parsePublicationRecord(text, PREVIOUS), null, text);
  });

  it('reads the one head the managed block carries, and nothing else', () => {
    assert.equal(previousPublicationHead(bodyAt([PREVIOUS, PREVIOUS]), PR), PREVIOUS);
    assert.equal(previousPublicationHead(bodyAt([PREVIOUS, RENDERED]), PR), null);
    assert.equal(previousPublicationHead(bodyAt(['abc1234']), PR), null);
    assert.equal(previousPublicationHead('No block here.', PR), null);
  });

  it('names the head and every run the carried frames came from', () => {
    const note = carriedFramesNote({ from: PREVIOUS, cases: ['case-1'], runs: { 'case-1': RUN } });
    assert.ok(note.includes(RUN) && note.includes(PREVIOUS.slice(0, 12)));
    assert.equal(carriedFramesNote(undefined), '');
  });
});

/** A body whose managed block carries one frame per head given. */
function bodyAt(heads) {
  const frames = heads.map(
    (head, index) => `![pr-${PR} f](${S3.baseUrl}/${S3.prefix}/${PR}/${head}/case-${index}.png)`
  );
  return [
    '<!-- fabricate:screenshots:start -->',
    '## Screenshots',
    ...frames,
    '<!-- fabricate:screenshots:end -->',
  ].join('\n\n');
}

/** A fake bucket: a record for `PREVIOUS`, a PNG per published case, and every request logged. */
function bucket({
  record = { head: PREVIOUS, rendered: RENDERED, cases: IDS, runs: {} },
  missing = [],
  status,
} = {}) {
  const requests = [];
  const prefix = `${S3.baseUrl}/${S3.prefix}/${PR}/${PREVIOUS}/`;
  const request = async (url, { method = 'GET' } = {}) => {
    requests.push({ url, method });
    const name = url.startsWith(prefix) ? url.slice(prefix.length) : null;
    const found =
      name === PUBLICATION_RECORD
        ? record !== null
        : record?.cases.includes(name?.replace(/\.png$/, '')) && !missing.includes(name);
    const ok = status === undefined ? Boolean(found) : status < 400;
    const text = typeof record === 'string' ? record : serializePublicationRecord(record ?? {});
    return { ok, status: ok ? 200 : 404, text: async () => text, arrayBuffer: async () => PNG };
  };
  return { request, requests };
}

/** A git double answering the fetch and the diff, logging each call. */
function gitDouble({ delta = ['docs/a.md'], fetchStatus = 0, diffStatus = 0 } = {}) {
  const calls = [];
  const git = (args) => {
    calls.push(args);
    if (args[0] === 'fetch') return { status: fetchStatus, stdout: '' };
    return { status: diffStatus, stdout: `${delta.join('\n')}\n` };
  };
  return { git, calls };
}

const planWith = (overrides = {}) =>
  planFromPullRequest({
    prNumber: PR,
    body: bodyAt([PREVIOUS]),
    required: ['case-1', 'case-2', 'case-99'],
    selected: ['case-1', 'case-2', 'case-99'],
    render: true,
    s3: S3,
    log: () => {},
    ...overrides,
  });

describe('planning a carry from the pull request', () => {
  it('carries the published cases, after comparing trees and checking every frame', async () => {
    const { request, requests } = bucket();
    const { git, calls } = gitDouble();
    const plan = await planWith({ request, git });
    assert.deepEqual(plan, {
      rerender: ['case-99'],
      carry: ['case-1', 'case-2'],
      from: PREVIOUS,
      verify: true,
    });
    assert.deepEqual(calls, [
      ['fetch', '--depth=1', '--no-tags', 'origin', RENDERED],
      ['diff', '--no-renames', '--name-only', RENDERED, 'HEAD'],
    ]);
    const heads = requests.filter((entry) => entry.method === 'HEAD').map((entry) => entry.url);
    assert.deepEqual(
      heads.map((url) => url.split('/').at(-1)),
      ['case-1.png', 'case-2.png']
    );
  });

  it('falls back to rendering every required case at each point a carry cannot be proven', async () => {
    const scenarios = {
      'no managed block': { body: 'Nothing published.' },
      'no record': { ...bucket({ record: null }) },
      'unreadable record': { ...bucket({ record: '{' }) },
      'another head': { ...bucket({ record: { head: RENDERED, rendered: RENDERED, cases: IDS } }) },
      'request throws': {
        request: async () => {
          throw new Error('offline');
        },
      },
      'failed fetch': { git: gitDouble({ fetchStatus: 128 }).git },
      'failed diff': { git: gitDouble({ diffStatus: 128 }).git },
      'render path': { git: gitDouble({ delta: ['docs/a.md', 'src/ui/x.svelte'] }).git },
      'expired frame': { ...bucket({ missing: ['case-2.png'] }) },
    };
    for (const [name, overrides] of Object.entries(scenarios)) {
      const plan = await planWith({ ...bucket(), git: gitDouble().git, ...overrides });
      assert.deepEqual(plan.carry, [], name);
      assert.deepEqual(plan.rerender, ['case-1', 'case-2', 'case-99'], name);
      assert.equal(plan.verify, true, name);
    }
  });

  it('reads nothing when nothing renders', async () => {
    const { request, requests } = bucket();
    const plan = await planWith({ request, git: gitDouble().git, render: false });
    assert.deepEqual(plan.rerender, []);
    assert.equal(requests.length, 0);
  });

  it('writes the plan as step outputs, and refuses a malformed PR number', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'view-lab-carry-plan-'));
    try {
      writeFileSync(join(dir, 'body.md'), bodyAt([PREVIOUS]));
      let outputs;
      const args = [
        'plan',
        '--body-file',
        join(dir, 'body.md'),
        '--required',
        'case-1,case-99',
        '--selected',
        'case-1,case-99',
        '--render',
        'true',
      ];
      const deps = {
        ...bucket(),
        git: gitDouble().git,
        s3: S3,
        root: dir,
        log: () => {},
        writeOutputs: (value) => {
          outputs = value;
        },
      };
      await runCarryCommand([...args, '--pr', PR], deps);
      assert.deepEqual(outputs, {
        apps: 'case-99',
        carry: 'case-1',
        carry_head: PREVIOUS,
        verify: 'true',
      });
      await assert.rejects(() => runCarryCommand([...args, '--pr', '1/../2'], deps));
      await assert.rejects(() =>
        runCarryCommand([...args, '--pr', PR], { ...deps, root: tmpdir() + '-elsewhere' })
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('fetching the carried frames', () => {
  const fetchInto = (dir, overrides = {}) =>
    fetchCarried({
      prNumber: PR,
      from: PREVIOUS,
      cases: ['case-1', 'case-2'],
      outputDir: join(dir, 'apps'),
      recordFile: join(dir, 'carried.json'),
      s3: S3,
      ...bucket({
        record: { head: PREVIOUS, rendered: RENDERED, cases: IDS, runs: { 'case-1': RUN } },
      }),
      ...overrides,
    });

  it('writes every carried frame and the run each was rendered by', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'view-lab-carry-fetch-'));
    try {
      await fetchInto(dir);
      for (const id of ['case-1', 'case-2']) {
        assert.deepEqual(readFileSync(join(dir, 'apps', `${id}.png`)), PNG);
      }
      const carried = JSON.parse(readFileSync(join(dir, 'carried.json'), 'utf8'));
      assert.deepEqual(carried, {
        from: PREVIOUS,
        cases: ['case-1', 'case-2'],
        runs: { 'case-1': RUN, 'case-2': null },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails rather than publish a smaller set', async () => {
    const notPng = async (url) => ({
      ok: true,
      status: 200,
      text: async () =>
        serializePublicationRecord({ head: PREVIOUS, rendered: RENDERED, cases: IDS }),
      arrayBuffer: async () => Buffer.from(url),
    });
    const failures = {
      'a frame is missing': bucket({ missing: ['case-2.png'] }),
      'a frame is not a PNG': { request: notPng },
      'the record is missing': bucket({ record: null }),
      'a case was never published': { cases: ['case-1', 'case-404'] },
      'the head is malformed': { from: 'HEAD' },
    };
    for (const [name, overrides] of Object.entries(failures)) {
      const dir = mkdtempSync(join(tmpdir(), 'view-lab-carry-fetch-'));
      try {
        await assert.rejects(() => fetchInto(dir, overrides), name);
        assert.equal(existsSync(join(dir, 'carried.json')), false, name);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('refuses a frame that was also rendered', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'view-lab-carry-fetch-'));
    try {
      await fetchInto(dir);
      await assert.rejects(() => fetchInto(dir));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** Every repository path the lab imports, following imports through `tests/`. */
function labImportTargets() {
  const queue = listFiles('tests/view-lab').filter((file) => /\.(?:m?js|svelte)$/.test(file));
  const [read, targets] = [new Set(), new Set()];
  while (queue.length > 0) {
    const file = queue.pop();
    if (read.has(file) || !existsSync(join(ROOT, file))) continue;
    read.add(file);
    const source = readFileSync(join(ROOT, file), 'utf8');
    for (const [, specifier] of source.matchAll(
      /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"?]+)/g
    )) {
      const target = posix.normalize(posix.join(posix.dirname(file), specifier));
      targets.add(target);
      if (target.startsWith('tests/') && /\.(?:m?js|svelte)$/.test(target)) queue.push(target);
    }
  }
  return targets;
}

function listFiles(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

describe('path arguments', () => {
  it('stay inside the working directory', () => {
    const root = join(tmpdir(), 'carry-root');
    assert.equal(workspacePath('a/b.md', root), join(root, 'a', 'b.md'));
    for (const escape of ['../outside.md', '/etc/passwd', '', undefined]) {
      assert.throws(() => workspacePath(escape, root), escape);
    }
  });
});
