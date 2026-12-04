/**
 * The iterative smoke walk's thirteen frames (issue 3046, packet B4) as one registration: the
 * capture map orders them as the harness takes them, the evidence recipes reach each from the
 * sources that draw it, the lab cases pair with them, and the budget and README agree.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  defaultRunTimeoutMs,
  EXPECTED_WALK_MS_BY_PROFILE,
} from '../scripts/lib/foundryRunBudget.js';
import {
  CLASS_A_LABELS,
  CLASS_B_LABELS,
  D0_SKIPPABLE_SECTIONS,
  SCREENSHOT_CAPTURE_ORDER,
} from '../scripts/lib/screenshotCaptureMap.js';
import { VIEW_LAB_CASES } from '../scripts/lib/viewLabCases.js';
import { mapChangedFilesToViews, VIEW_RECIPES } from '../scripts/ui-pr-screenshot-evidence.mjs';

const read = (path) => readFileSync(path, 'utf8');
const SECTION_FILE = 'scripts/foundry-smoke/scenarios/d0-iterative.mjs';
const PLAYER_FILE = 'scripts/foundry-smoke/scenarios/phase-e-iterative-attempts.mjs';
const CS = 'manager-crafting-settings-iterative';

const MANAGER_LABELS = Object.freeze([
  `${CS}-switch-in`,
  CS,
  'manager-recipes-iterative-setup-notice',
  'manager-iterative-counters',
  'manager-iterative-actions',
  'manager-iterative-action-edit',
  'manager-recipe-edit-iterative',
  'manager-recipe-edit-iterative-results',
  `${CS}-multistep-disable-confirm`,
  `${CS}-blocked`,
  `${CS}-switch-out`,
]);
const PLAYER_LABELS = Object.freeze([
  'player-journal-iterative-cards',
  'player-crafting-iterative-in-progress',
]);
const ALL_LABELS = [...MANAGER_LABELS, ...PLAYER_LABELS];
/** The frames whose state lives in the manager's store rather than the world. */
const STAGED_LABELS = Object.freeze([
  `${CS}-switch-in`,
  `${CS}-multistep-disable-confirm`,
  `${CS}-blocked`,
  `${CS}-switch-out`,
]);
/** The frames with a lab twin; the multi-step confirm is a Foundry dialog the lab does not draw. */
const PAIRED_LABELS = ALL_LABELS.filter((label) => label !== `${CS}-multistep-disable-confirm`);

/** The labels a scenario source captures, in the order its `run` reaches them. */
function labelsInCallOrder(source) {
  const runAt = source.indexOf('export default {');
  assert.ok(runAt > 0, 'the scenario exports its default object');
  const head = source.slice(0, runAt);
  const starts = [...head.matchAll(/^(?:export )?async function (\w+)/gm)].map((match) => ({
    name: match[1],
    at: match.index,
  }));
  const byFunction = starts.map((start, index) => ({
    name: start.name,
    labels: [
      ...head
        .slice(start.at, starts[index + 1]?.at ?? head.length)
        .matchAll(/screenshot\(page, '([^']+)'\)/g),
    ].map((match) => match[1]),
  }));
  const run = source.slice(runAt);
  return byFunction
    .filter((entry) => entry.labels.length > 0)
    .map((entry) => ({ ...entry, at: run.indexOf(`${entry.name}(`) }))
    .sort((a, b) => a.at - b.at)
    .flatMap((entry) => {
      assert.ok(entry.at >= 0, `${entry.name} captures frames but the section never calls it`);
      return entry.labels;
    });
}

test("the iterative D0 span lists the section's frames in the order its run takes them", () => {
  const span = D0_SKIPPABLE_SECTIONS.find((section) => section.name === 'iterative');
  assert.deepEqual([...span.labels], MANAGER_LABELS);
  assert.deepEqual(labelsInCallOrder(read(SECTION_FILE)), [...span.labels]);
});

test('the player frames close the capture order, taken Journal then Crafting behind a screenshot-phase gate', () => {
  assert.deepEqual(SCREENSHOT_CAPTURE_ORDER.slice(-2), PLAYER_LABELS);
  assert.ok(
    SCREENSHOT_CAPTURE_ORDER.indexOf('fabricate-journal-craft-detail') <
      SCREENSHOT_CAPTURE_ORDER.indexOf(PLAYER_LABELS[0])
  );
  const source = read(PLAYER_FILE);
  const labels = [...source.matchAll(/screenshot\(page, '([^']+)'\)/g)].map((match) => match[1]);
  assert.deepEqual(labels, PLAYER_LABELS);
  // Each frame follows the tab that draws it.
  const at = (text) => source.indexOf(text);
  assert.ok(at("await open('journal')") < at(`'${PLAYER_LABELS[0]}'`));
  assert.ok(at(`'${PLAYER_LABELS[0]}'`) < at("await open('crafting')"));
  assert.ok(at("await open('crafting')") < at(`'${PLAYER_LABELS[1]}'`));
  // The capture runs only under the screenshot phases, and once.
  assert.equal(source.match(/await capturePlayerWorkpiece\(/g)?.length, 1);
  assert.match(
    source,
    /if \(ctx\.profile\.RUN_SCREENSHOT_PHASES\) \{\s*await capturePlayerWorkpiece\(ctx,/,
    'a profile that takes no screenshots must not open the player apps for frames'
  );
});

test('the staged frames are class B, the player frames class A, and the classes stay disjoint', () => {
  for (const label of ALL_LABELS) {
    assert.equal(
      CLASS_B_LABELS.has(label),
      STAGED_LABELS.includes(label),
      `${label} class B membership`
    );
    // The player's workpiece is persisted run state, as the Journal's craft detail is.
    assert.equal(CLASS_A_LABELS.has(label), PLAYER_LABELS.includes(label), `${label} class A`);
  }
  for (const label of CLASS_B_LABELS) {
    assert.ok(!CLASS_A_LABELS.has(label), `${label} is in both classes`);
  }
});

const filesIn = (dir) => readdirSync(dir).map((name) => `${dir}/${name}`);
const MANAGER = 'src/ui/svelte/apps/manager';
const idsFor = (file) => mapChangedFilesToViews([file]).map((view) => view.id);

/** Each source that draws a frame, with the frames a change to it must re-capture. */
const SOURCES = Object.freeze([
  [
    [`${MANAGER}/CraftingSettingsView.svelte`, ...filesIn(`${MANAGER}/crafting-settings`)],
    [`${CS}-switch-in`, CS, `${CS}-multistep-disable-confirm`, `${CS}-blocked`, `${CS}-switch-out`],
  ],
  [['src/ui/svelte/stores/multiStepDisableConfirm.js'], [`${CS}-multistep-disable-confirm`]],
  [
    [
      `${MANAGER}/RecipesBrowserView.svelte`,
      `${MANAGER}/recipes/recipeBrowserLabels.js`,
      'src/ui/svelte/stores/recipeIterativeStatus.js',
      'src/ui/model/iterativeRecipeIssues.js',
    ],
    ['manager-recipes-iterative-setup-notice'],
  ],
  [
    [
      ...filesIn(`${MANAGER}/iterative`),
      'src/ui/model/iterativeLibraryNames.js',
      'src/ui/model/iterativeSessionModes.js',
      'src/ui/model/iterativeRecipeIssues.js',
    ],
    ['manager-iterative-counters', 'manager-iterative-actions', 'manager-iterative-action-edit'],
  ],
  [
    filesIn(`${MANAGER}/recipe/iterative`),
    ['manager-recipe-edit-iterative', 'manager-recipe-edit-iterative-results'],
  ],
  [
    [
      ...filesIn('src/ui/svelte/apps/journal/iterative'),
      'src/ui/presenters/iterative/workpieceStepCard.js',
      'src/ui/presenters/iterative/sessionCheckKind.js',
    ],
    ['player-journal-iterative-cards'],
  ],
  [
    [
      'src/ui/svelte/apps/crafting/detail/IterativeRecipeBody.svelte',
      'src/ui/presenters/iterative/iterativeWorkpieceKicker.js',
    ],
    ['player-crafting-iterative-in-progress'],
  ],
]);

test('every iterative frame is claimed by exactly one recipe, over each source that draws it', () => {
  for (const label of ALL_LABELS) {
    const claimants = VIEW_RECIPES.filter((recipe) => recipe.smokeLabels.includes(label));
    assert.deepEqual(
      claimants.map((recipe) => recipe.id),
      [label],
      `${label} is published by its own single-label recipe`
    );
    assert.deepEqual(claimants[0].smokeLabels, [label], `${label} recipe publishes one state`);
  }
  for (const [files, labels] of SOURCES) {
    assert.ok(files.length > 0);
    for (const file of files) {
      const ids = idsFor(file);
      for (const label of labels) assert.ok(ids.includes(label), `${file} must select ${label}`);
    }
  }
});

test('the crafting check strip re-captures the iterative settings frame, and no other library file does', () => {
  const strip = `${MANAGER}/iterative/RoutedCheckStrip.svelte`;
  assert.ok(idsFor(strip).includes(CS), `${strip} must select ${CS}`);
  const others = filesIn(`${MANAGER}/iterative`).filter((name) => name !== strip);
  assert.ok(others.length > 0);
  assert.deepEqual(
    others.filter((file) => idsFor(file).includes(CS)),
    [],
    `only the strip selects ${CS}`
  );
});

test("the manager library and the recipe editor select their own iterative frames, not each other's", () => {
  const libraryLabels = SOURCES[3][1];
  const editorLabels = SOURCES[4][1];
  for (const file of SOURCES[3][0]) {
    for (const label of editorLabels)
      assert.ok(!idsFor(file).includes(label), `${file} selects ${label}`);
  }
  for (const file of SOURCES[4][0]) {
    for (const label of libraryLabels)
      assert.ok(!idsFor(file).includes(label), `${file} selects ${label}`);
  }
});

test('each paired iterative frame has one lab twin that reaches the smoke as a window', () => {
  for (const label of PAIRED_LABELS) {
    const twins = VIEW_LAB_CASES.filter((viewCase) => viewCase.smokeLabels?.includes(label));
    assert.equal(twins.length, 1, `${label} is claimed by one lab case`);
    assert.equal(twins[0].id, label, `${label} pairs with the case of the same id`);
    assert.equal(twins[0].reaches, 'window', `${label} twin reaches as a window`);
    assert.deepEqual(twins[0].smokeLabels, [label]);
  }
  const claimed = VIEW_LAB_CASES.filter((viewCase) =>
    viewCase.smokeLabels?.some((label) => ALL_LABELS.includes(label))
  );
  assert.equal(
    claimed.length,
    PAIRED_LABELS.length,
    'no other case claims an iterative smoke frame'
  );
});

test('the long-walk budget and the README state the same walk', () => {
  const readme = read('scripts/README.md');
  const full = defaultRunTimeoutMs('full') / 60_000;
  assert.equal(defaultRunTimeoutMs('screenshots') / 60_000, full);
  const budgets = [...readme.matchAll(/(?:derive|already gets) ~(\d+) minutes/g)].map((match) =>
    Number(match[1])
  );
  assert.equal(budgets.length, 2, 'the README states the derived budget twice');
  for (const minutes of budgets)
    assert.equal(minutes, full, 'the README budget is the derived one');
  const walkMinutes = EXPECTED_WALK_MS_BY_PROFILE.full / 60_000;
  const walks = [...readme.matchAll(/~(\d+)-minute walk/g)].map((match) => Number(match[1]));
  assert.ok(walks.length > 0);
  for (const minutes of walks)
    assert.equal(minutes, walkMinutes, "the README walk length is the budget's");
});

test("the README names the walk's last D0 capture as the milestone", () => {
  const readme = read('scripts/README.md');
  const last = D0_SKIPPABLE_SECTIONS.at(-1).labels.at(-1);
  const named = [
    ...readme.matchAll(/`(manager-[\w-]+)` milestone\)/g),
    ...readme.matchAll(/flips true immediately after the `([\w-]+)` screenshot/g),
  ].map((match) => match[1]);
  assert.equal(named.length, 2);
  for (const label of named) assert.equal(label, last);
});

test('phase B sweeps the leftover iterative systems a killed run can leave behind', () => {
  const phaseB = read('scripts/foundry-smoke/scenarios/phase-b-actors-items.mjs');
  for (const file of ['d0-iterative', 'phase-e-iterative-attempts']) {
    const name = read(`scripts/foundry-smoke/scenarios/${file}.mjs`).match(
      /name: '(Smoke Iterative [A-Za-z]+)'/
    )[1];
    assert.ok(phaseB.includes(`'${name}',`), `${name} is in the stale-systems set`);
  }
});

test("the studio's actor copy filter tests both the V13 stats field and the V14 flag", () => {
  const src = read(SECTION_FILE);
  const filter = src.match(/const copies = actor\.items\.filter\(([\s\S]*?)\);\n/)[1];
  assert.match(filter, /_stats\?\.compendiumSource === ingotUuid/);
  assert.match(filter, /flags\?\.core\?\.sourceId === ingotUuid/);
});
