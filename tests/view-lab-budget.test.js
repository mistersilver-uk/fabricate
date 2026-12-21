import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { decideScreenshotGate } from '../scripts/lib/screenshotEvidenceMatching.js';
import {
  FRAME_BUDGET,
  FULL_SELECTION_LABEL,
  SPECIFIC_CASE_LIMIT,
  budgetedCaseSelection,
  hasFullSelectionLabel,
  isCommentOnlyPatch,
  omittedCasesNote,
} from '../scripts/lib/viewLabBudget.js';
import {
  LAB_SURFACE_CASE_IDS,
  compareSurfaceRepresentative,
  labSurfaceKey,
  mapChangedFilesToCases,
} from '../scripts/lib/viewLabCases.js';
import {
  explainScreenshotEvidenceFailure,
  hasUiChanges,
  isExemptByLabel,
  upsertScreenshotsBlock,
  validateChangedFilesForCheck,
} from '../scripts/ui-pr-screenshot-evidence.mjs';

import { evaluate, parseJobs, unwrap } from './helpers/workflow-source.js';
import { seededRandom } from './helpers/worldScopeCorpus.js';

const WIDE_RENDER_FILE = 'src/ui/svelte/apps/crafting/RollPrompt.svelte';
const NARROW_RENDER_FILE = 'src/ui/svelte/apps/ActorSelectTopBar.svelte';
const PRODUCT_JS = 'src/bootstrap/companionFacade.js';
const UNATTRIBUTED_LAB_INPUT = 'scripts/lib/view-lab-cases/caseConstants.js';

const ids = (cases) => cases.map((viewCase) => viewCase.id);

/** A seeded sample of tracked files across every kind the selector distinguishes. */
const POOL = (() => {
  const tracked = execFileSync(
    'git',
    ['ls-files', 'src', 'styles', 'lang', 'tests/view-lab', 'scripts/lib/view-lab-cases', 'docs'],
    { encoding: 'utf8' }
  )
    .split('\n')
    .filter(Boolean);
  const random = seededRandom(3603);
  return tracked.filter(() => random() < 0.08);
})();

const sample = (random, size) =>
  Array.from({ length: size }, () => POOL[Math.floor(random() * POOL.length)]);

describe('the budgeted selection', () => {
  it('is a bounded, non-empty subset of the full selection, whatever order the files come in', () => {
    assert.ok(POOL.length > 100, `the sampled pool holds only ${POOL.length} files`);
    const random = seededRandom(17);
    let truncated = 0;
    for (let round = 0; round < 60; round += 1) {
      const files = sample(random, 1 + Math.floor(random() * 40));
      const full = ids(mapChangedFilesToCases(files));
      const budgeted = ids(budgetedCaseSelection(files));
      const row = JSON.stringify(files);
      assert.ok(
        budgeted.every((id) => full.includes(id)),
        row
      );
      assert.equal(budgeted.length > 0, full.length > 0, row);
      assert.ok(budgeted.length <= FRAME_BUDGET, row);
      assert.equal(new Set(budgeted).size, budgeted.length, row);
      assert.deepEqual(ids(budgetedCaseSelection(files, { full: true })), full, row);
      const reversed = ids(budgetedCaseSelection(files.toReversed()));
      assert.deepEqual(reversed, budgeted, row);
      if (full.length > FRAME_BUDGET) truncated += 1;
    }
    assert.ok(truncated > 5, 'too few samples exceeded the budget to test it');
  });

  it('keeps every case of a file that selects few, ahead of any surface representative', () => {
    const narrow = ids(mapChangedFilesToCases([NARROW_RENDER_FILE]));
    assert.ok(narrow.length > 1 && narrow.length <= SPECIFIC_CASE_LIMIT);
    assert.deepEqual(ids(budgetedCaseSelection([NARROW_RENDER_FILE])), narrow);
    const both = ids(budgetedCaseSelection([WIDE_RENDER_FILE, NARROW_RENDER_FILE]));
    assert.deepEqual(both.slice(0, narrow.length), narrow);
  });

  it('keeps the best photograph of each surface for a product file that selects many', () => {
    const wide = mapChangedFilesToCases([WIDE_RENDER_FILE]);
    assert.ok(wide.length > SPECIFIC_CASE_LIMIT);
    const budgeted = budgetedCaseSelection([WIDE_RENDER_FILE]);
    const surfaces = new Set(wide.map(labSurfaceKey));
    assert.equal(budgeted.length, Math.min(surfaces.size, FRAME_BUDGET));
    assert.equal(new Set(budgeted.map(labSurfaceKey)).size, budgeted.length);
    for (const chosen of budgeted) {
      const rivals = wide.filter((viewCase) => labSurfaceKey(viewCase) === labSurfaceKey(chosen));
      assert.ok(
        rivals.every((rival) => compareSurfaceRepresentative(rival, chosen) >= 0),
        chosen.id
      );
    }
  });

  it('keeps surface coverage for a lab input, truncated at the budget', () => {
    const budgeted = ids(budgetedCaseSelection([UNATTRIBUTED_LAB_INPUT]));
    assert.deepEqual(budgeted, LAB_SURFACE_CASE_IDS.slice(0, FRAME_BUDGET));
  });

  it('renders product-file representatives first, so the budget drops lab-surface cases', () => {
    const product = ids(budgetedCaseSelection([WIDE_RENDER_FILE]));
    const both = ids(budgetedCaseSelection([UNATTRIBUTED_LAB_INPUT, WIDE_RENDER_FILE]));
    const offered = new Set([...product, ...LAB_SURFACE_CASE_IDS]);
    assert.ok(offered.size > FRAME_BUDGET, 'the pair must overflow the budget');
    assert.equal(both.length, FRAME_BUDGET);
    assert.deepEqual(both.slice(0, product.length), product);
    const dropped = [...offered].filter((id) => !both.includes(id));
    assert.ok(dropped.length > 0);
    for (const id of dropped) assert.ok(LAB_SURFACE_CASE_IDS.includes(id), id);
  });

  it('honours the full-selection label from the PR labels', () => {
    assert.equal(hasFullSelectionLabel(['ui', FULL_SELECTION_LABEL]), true);
    assert.equal(hasFullSelectionLabel(['ui', `${FULL_SELECTION_LABEL}-not`]), false);
  });
});

describe('a comment-only change to a product file', () => {
  const comment = '@@ -1,2 +1,3 @@\n // one\n+// two\n-/* three */\n+\n';
  const code = '@@ -1,2 +1,3 @@\n // one\n+// two\n+export const value = 1;\n';

  it('is recognised only for a .js product file with a parseable, inert patch', () => {
    assert.equal(isCommentOnlyPatch(PRODUCT_JS, comment), true);
    for (const [file, patch] of [
      [PRODUCT_JS, code],
      [PRODUCT_JS, ''],
      [PRODUCT_JS, undefined],
      [PRODUCT_JS, 'not a diff'],
      [WIDE_RENDER_FILE, comment],
      ['tests/view-lab/mount.js', comment],
    ]) {
      assert.equal(isCommentOnlyPatch(file, patch), false, `${file} ${JSON.stringify(patch)}`);
    }
  });

  it('renders one frame alone, and selects as before with code or without a patch', () => {
    const full = ids(mapChangedFilesToCases([PRODUCT_JS]));
    const of = (patch) =>
      ids(budgetedCaseSelection([PRODUCT_JS], { patches: { [PRODUCT_JS]: patch } }));
    assert.deepEqual(of(comment), full.slice(0, 1));
    assert.ok(of(code).length > 1);
    assert.deepEqual(of(code), of(undefined));
    const withNarrow = budgetedCaseSelection([PRODUCT_JS, NARROW_RENDER_FILE], {
      patches: { [PRODUCT_JS]: comment },
    });
    assert.deepEqual(ids(withNarrow), ids(mapChangedFilesToCases([NARROW_RENDER_FILE])));
  });
});

describe('the budget and the gate', () => {
  const HEAD = 'f'.repeat(40);
  const gateFor = (files, body) =>
    decideScreenshotGate({
      runGh: () => ({ status: 1, stdout: '', stderr: 'no call expected' }),
      sleep: async () => {},
      now: () => 0,
      evaluate: {
        isExempt: isExemptByLabel,
        validateChangedFiles: validateChangedFilesForCheck,
        isArmed: hasUiChanges,
        explainMissingEvidence: explainScreenshotEvidenceFailure,
      },
      changedFiles: files,
      body,
      headSha: HEAD,
      prNumber: 7,
      captureEligible: true,
      captureResult: 'success',
      captureSelected: true,
    });

  it('passes a body carrying frames for only the budgeted cases', async () => {
    const random = seededRandom(29);
    let judged = 0;
    for (let round = 0; round < 25; round += 1) {
      const files = [WIDE_RENDER_FILE, ...sample(random, 10)];
      const budgeted = ids(budgetedCaseSelection(files));
      const frames = budgeted.map(
        (id) => `![pr-7 ${id}](https://b.test/pr-screenshots/7/${HEAD}/${id}.png)`
      );
      const verdict = await gateFor(files, upsertScreenshotsBlock('Body.', frames.join('\n\n')));
      assert.equal(verdict.exitCode, 0, `${JSON.stringify(files)}: ${verdict.code}`);
      judged += 1;
    }
    assert.equal(judged, 25);
  });

  it('states how many cases were left out and the label that renders them', () => {
    assert.equal(omittedCasesNote(0), '');
    assert.equal(omittedCasesNote('x'), '');
    const note = omittedCasesNote(7);
    assert.ok(note.includes(FULL_SELECTION_LABEL));
    assert.match(note, /\b7\b/);
  });
});

describe('the budget in the capture workflow', () => {
  const jobs = parseJobs(readFileSync('.github/workflows/pr-screenshots.yml', 'utf8'));
  const step = (job, name) => jobs[job].steps.find((candidate) => candidate.name === name);

  it('reads the live labels, and counts what it leaves out against the full selection', () => {
    const fetch = step('select', 'Fetch the changed files');
    const select = jobs.select.steps.find((candidate) => candidate.id === 'select');
    assert.match(fetch.run, /> labels\.txt/);
    const start = select.run.indexOf('REQUIRED=');
    const end = select.run.indexOf('\n', select.run.indexOf('echo "omitted='));
    const dir = mkdtempSync(join(tmpdir(), 'budget-omitted-'));
    try {
      for (const [lines, required, omitted] of [
        ['true\na,b,c\n\na', 'a', '2'],
        ['true\na,b\n\na,b', 'a,b', '0'],
        ['false\n\n\n', '', '0'],
      ]) {
        const output = join(dir, 'out');
        writeFileSync(output, '');
        const ran = spawnSync('bash', ['-eo', 'pipefail'], {
          input: `IDS=$(printf '%s' "$SELECTION" | sed -n 2p)\n${select.run.slice(start, end)}`,
          encoding: 'utf8',
          env: { PATH: process.env.PATH, SELECTION: lines, GITHUB_OUTPUT: output },
        });
        assert.equal(ran.status, 0, ran.stderr);
        const outputs = Object.fromEntries(
          readFileSync(output, 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((line) => line.split('='))
        );
        assert.deepEqual(outputs, { required, omitted }, JSON.stringify(lines));
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('renders the whole selection when the PR carries the full-selection label', () => {
    const select = jobs.select.steps.find((candidate) => candidate.id === 'select');
    const dir = mkdtempSync(join(tmpdir(), 'budget-label-'));
    try {
      symlinkSync(resolve('scripts'), join(dir, 'scripts'));
      symlinkSync(resolve('package.json'), join(dir, 'package.json'));
      const files = [WIDE_RENDER_FILE, UNATTRIBUTED_LAB_INPUT];
      const jsonl = files.map((filename) => JSON.stringify({ filename, patch: '' })).join('\n');
      writeFileSync(join(dir, 'changed-files.jsonl'), jsonl);
      const outputsWith = (labels) => {
        writeFileSync(join(dir, 'labels.txt'), labels.join('\n'));
        writeFileSync(join(dir, 'out'), '');
        const ran = spawnSync('bash', ['-eo', 'pipefail'], {
          input: select.run,
          cwd: dir,
          encoding: 'utf8',
          env: { PATH: process.env.PATH, LIBRARY: '', GITHUB_OUTPUT: join(dir, 'out') },
        });
        assert.equal(ran.status, 0, ran.stderr);
        return Object.fromEntries(
          readFileSync(join(dir, 'out'), 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
        );
      };
      const full = ids(mapChangedFilesToCases(files)).join(',');
      const bounded = outputsWith(['ui']);
      assert.equal(bounded.ids, full);
      assert.equal(bounded.required.split(',').length, FRAME_BUDGET);
      assert.ok(Number(bounded.omitted) > 0);
      const labelled = outputsWith(['ui', FULL_SELECTION_LABEL]);
      assert.equal(labelled.required, full);
      assert.equal(labelled.omitted, '0');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('plans the carry from the budgeted cases and notes the omitted count on publish', () => {
    const plan = step('select', 'Plan which frames render and which carry forward');
    assert.equal(plan.env.REQUIRED, '${{ steps.select.outputs.required }}');
    assert.equal(plan.env.SELECTED, '${{ steps.select.outputs.ids }}');
    const publish = step('capture', "Publish into the PR's screenshot block");
    assert.equal(publish.env.OMITTED_CASES, '${{ needs.select.outputs.omitted }}');
    assert.ok(publish.run.includes('--omitted-cases "$OMITTED_CASES"'));
    const gate = step('check-screenshots', 'Check for screenshots in UI/UX PRs');
    const selected = unwrap(gate.env.CAPTURE_SELECTED);
    const needs = { select: { outputs: { ids: 'a,b', library: '' } } };
    assert.equal(evaluate(selected, { needs }), true, 'the gate still reads the full selection');
  });
});
