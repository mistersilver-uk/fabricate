/** The add-new essence offer, as a CLOSED set of consumers. */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';

import { measureImporters } from '../scripts/lib/componentImporters.js';
import {
  selectableEssenceOptions,
  visibleEssenceOptions,
} from '../src/ui/model/essenceValidation.js';

const repoRoot = resolve(import.meta.dirname, '..');
const uiRoot = join(repoRoot, 'src/ui');
const PICKER_ROW = 'src/ui/svelte/components/PickerRow.svelte';
/** The row's own name field, which draws the essence search for the row's caller. */
const PICKER_ROW_NAME_FIELD = 'src/ui/svelte/components/PickerRowNameField.svelte';

/** The enumerated consumers, each with the projection it applies. */
const CONSUMERS = Object.freeze([
  ['src/ui/svelte/apps/manager/component/ComponentEssencesCard.svelte', 'visibleEssenceOptions'],
  ['src/ui/svelte/apps/manager/components/ComponentBulkEditPanel.svelte', 'visibleEssenceOptions'],
  ['src/ui/presenters/ingredientOffer.js', 'visibleEssenceOptions'],
  // The world Component entry's `Essence contribution` card: the same quantity grid over the
  // world essence catalogue, whose `enabled` is the world master switch — an offer and the
  // editing surface for the world map at once.
  ['src/ui/svelte/apps/manager/scoped/WorldComponentEntryPage.svelte', 'visibleEssenceOptions'],
]);

/** Importers of `PickerRow.svelte` that hand it no essence catalogue: path to the reason. */
const ROW_CALLERS_WITHOUT_ESSENCES = Object.freeze({
  'src/ui/svelte/apps/manager/component/ComponentSalvageCard.svelte':
    'A salvage result names a component and nothing else, so its catalogue has no essence kind.',
  'src/ui/svelte/apps/manager/gathering-task/GatheringTaskDropRows.svelte':
    'A drop rule names a component and nothing else, so its catalogue has no essence kind.',
  'src/ui/svelte/components/ChoiceGroup.svelte':
    "The group draws its caller's offer, whose essence catalogue `ingredientOffer.js` projects.",
  'src/ui/svelte/components/ChoiceGroupIngredient.svelte':
    "The group's ingredient side draws the same offer, whose essence catalogue `ingredientOffer.js` projects.",
  'src/ui/svelte/apps/manager/ProgressiveStageList.svelte':
    'A progressive stage names a component and nothing else, so its catalogue has no essence kind.',
  'src/ui/publishedComponents.svelte.js':
    "The published seam's adapter mounts the row for a companion with the companion's own catalogue, so the companion offers its essences and Fabricate offers none.",
});

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), 'utf8');
}

function uiSourceFiles() {
  return readdirSync(uiRoot, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(svelte|js)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((absolute) => absolute.slice(repoRoot.length + 1).replaceAll('\\', '/'));
}

test('every enumerated consumer imports AND applies its projection', () => {
  for (const [path, projection] of CONSUMERS) {
    const source = read(path);
    assert.match(
      source,
      new RegExp(`import\\s*\\{\\s*${projection}\\s*\\}\\s*from\\s*'[^']*essenceValidation\\.js'`),
      `${path} imports ${projection}`
    );
    assert.match(source, new RegExp(`${projection}\\(`), `${path} calls ${projection}`);
  }
});

test('no consumer filters the essence PROP itself', () => {
  // The destructive shape, and the reason the projection exists at all.
  const destructive = /(essenceOptions|essenceDefinitions)\s*(\|\|\s*\[\])?\s*\)?\s*\.filter\s*\(/;
  for (const path of uiSourceFiles()) {
    assert.ok(
      !destructive.test(read(path)),
      `${path} filters the essence prop directly; route the OFFER through essenceValidation.js instead`
    );
  }
});

test('the consumer list is CLOSED — no unlisted file renders an essence add', () => {
  // The mirror guard. Every add-affordance in the manager carries a `data-recipe-add` essence token
  // or drives an essence quantity card, so a new one is findable from source even before it has a
  // test.
  const ADD_MARKERS = [
    /data-recipe-option-essence/,
    /<EssenceQuantityCard/,
    /class="essence-card"/,
  ];
  const listed = new Set(CONSUMERS.map(([path]) => path));
  // `PickerRow` draws the essence field from its caller's catalogue, so every importer is the
  // consumer in its place unless it is excluded with a reason.
  const rowCallers = measureImporters(repoRoot).importersOf(PICKER_ROW);
  assert.ok(rowCallers.length > 0, 'nothing imports the row, so the clause below is vacuous');
  assert.deepEqual(
    rowCallers.filter(
      (path) => !listed.has(path) && !Object.hasOwn(ROW_CALLERS_WITHOUT_ESSENCES, path)
    ),
    [],
    'an importer of the row is neither a listed consumer nor excluded with a reason'
  );
  for (const [path, reason] of Object.entries(ROW_CALLERS_WITHOUT_ESSENCES)) {
    assert.ok(rowCallers.includes(path), `${path} is excluded and no longer imports the row`);
    assert.ok(!listed.has(path), `${path} is both a consumer and excluded`);
    assert.ok(String(reason).trim() !== '', `${path} is excluded without a reason`);
  }

  const rendering = uiSourceFiles().filter((path) => {
    const source = read(path);
    return ADD_MARKERS.some((marker) => marker.test(source));
  });

  assert.ok(
    rendering.length > 0,
    'the markers still match something — a vacuous scan proves nothing'
  );
  assert.deepEqual(
    rendering.filter(
      (path) => !listed.has(path) && path !== PICKER_ROW && path !== PICKER_ROW_NAME_FIELD
    ),
    [],
    'an essence add-affordance exists in a file the offer projection does not cover'
  );
});

// visibleEssenceOptions — the offer, plus whatever the caller says is in play

const OPTIONS = Object.freeze([
  Object.freeze({ id: 'air', name: 'Air', enabled: false, quantity: 0 }),
  Object.freeze({ id: 'earth', name: 'Earth', enabled: true, quantity: 0 }),
  Object.freeze({ id: 'fire', name: 'Fire', enabled: false, quantity: 3 }),
  Object.freeze({ id: 'water', name: 'Water' }),
]);

test('visibleEssenceOptions keeps the offer plus anything already in play', () => {
  assert.deepEqual(
    visibleEssenceOptions(OPTIONS, (option) => option.quantity > 0).map((option) => option.id),
    ['earth', 'fire', 'water'],
    'the disabled-but-carried essence survives; the disabled-and-uncarried one does not'
  );
});

test('negative control: with no retained predicate it IS the plain offer', () => {
  assert.deepEqual(
    visibleEssenceOptions(OPTIONS).map((option) => option.id),
    selectableEssenceOptions(OPTIONS).map((option) => option.id),
    'so a passing retained-arm test cannot be measuring a filter that filters nothing'
  );
});

test('input ORDER is preserved, because it is the system vocabulary order', () => {
  const reversed = [...OPTIONS].reverse();
  assert.deepEqual(
    visibleEssenceOptions(reversed, () => false).map((option) => option.id),
    ['water', 'earth'],
    'the projection never re-sorts; the two essence grids read the same order as the library'
  );
});

test('visibleEssenceOptions is total over junk and never mutates its input', () => {
  assert.deepEqual(visibleEssenceOptions(null), []);
  assert.deepEqual(visibleEssenceOptions('fire'), []);
  assert.notEqual(visibleEssenceOptions(OPTIONS), OPTIONS);
  assert.equal(OPTIONS.length, 4, 'the unfiltered list is untouched');
});

test('a retained predicate that throws nothing but returns junk is treated as NOT retained', () => {
  // `=== true`, not truthiness: a predicate returning a truthy object would otherwise
  // retain every row and the offer would silently stop filtering.
  assert.deepEqual(
    visibleEssenceOptions(OPTIONS, () => 'yes').map((option) => option.id),
    ['earth', 'water']
  );
});
