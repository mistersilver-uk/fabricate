/**
 * Disclosures through export and import: byte-equal in keep mode, and in copy mode the Tool
 * re-key moves a recipe's `toolDisclosures` key with the Tool, keeping the first of two keys that
 * land on one id and reporting it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

const { makeHarness, exportCurrent } = await import('./helpers/authoringExportHarness.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { CompendiumImporter } = await import('../src/systems/CompendiumImporter.js');
const { REFERENCE_KINDS } = await import('../src/systems/importReferenceResolver.js');
const { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID, normalizeExportEnvelope } =
  await import('./helpers/fullAuthoringFixture.js');

const HAMMER = 'sys-tool-hammer';
const WORLD_HAMMER = 'world-hammer';
const SHOWN = { description: 'own', text: 'Grey salt.', openSheet: true };
const HIDDEN = { ...SHOWN, hidden: true, hiddenName: 'Strange salt', hiddenHint: 'Ash.' };

/** The fixture's first recipe, disclosing on every carrier. */
function disclosingFixture(toolIds = [HAMMER], toolDisclosures = { [HAMMER]: SHOWN }) {
  const fixture = buildFullAuthoringFixture();
  const part = (componentId, disclosure) => ({
    quantity: 1,
    match: { type: 'component', componentId },
    ...(disclosure && { disclosure }),
  });
  Object.assign(fixture.recipes[0], {
    toolIds,
    toolDisclosures,
    ingredientSets: [
      {
        id: 'set-1',
        ingredientGroups: [
          {
            id: 'grp-1',
            options: [
              part('comp-ore', SHOWN),
              { allOf: [part('comp-herb', SHOWN), part('comp-ore', null)] },
            ],
          },
        ],
      },
    ],
    resultGroups: [
      {
        id: 'rg-1',
        name: 'Spoils',
        results: [
          { id: 'flat', componentId: 'comp-herb', quantity: 1, disclosure: HIDDEN },
          {
            id: 'pick',
            alternatives: [
              { id: 'a', componentId: 'comp-ore', quantity: 1, disclosure: HIDDEN },
              {
                id: 'b',
                allOf: [
                  { id: 'b1', componentId: 'comp-herb', disclosure: SHOWN },
                  { id: 'b2', componentId: 'comp-ore' },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  return fixture;
}

test('keep mode: every disclosure survives export → import → export byte-equal', async () => {
  const h = makeHarness(disclosingFixture());
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  const [recipe] = first.recipes;
  assert.deepEqual(recipe.toolDisclosures, { [HAMMER]: SHOWN });
  const [option, allOf] = recipe.ingredientSets[0].ingredientGroups[0].options;
  assert.deepEqual(option.disclosure, SHOWN);
  assert.deepEqual(allOf.allOf[0].disclosure, SHOWN);
  const [flat, pick] = recipe.resultGroups[0].results;
  assert.deepEqual(flat.disclosure, HIDDEN);
  assert.deepEqual(pick.alternatives[0].disclosure, HIDDEN);
  assert.deepEqual(pick.alternatives[1].allOf[0].disclosure, SHOWN);

  const importer = new CompendiumImporter(h.systemManager, h.recipeManager, {
    environmentStore: h.environmentStore,
    getSetting: h.getSetting,
    setSetting: h.setSetting,
    isGM: () => true,
  });
  await importer.importFromPackData(prepareForImport(first, 'keep'), { overwriteExisting: true });
  const second = exportCurrent(h, FIXTURE_SYSTEM_ID);
  assert.equal(
    JSON.stringify(normalizeExportEnvelope(second).recipes),
    JSON.stringify(normalizeExportEnvelope(first).recipes)
  );
});

/** `foundry.utils.parseUuid`'s `embedded` answer for the uuid spellings these fixtures use. */
function parseUuid(uuid) {
  const parts = String(uuid).split('.');
  return { embedded: parts.slice(parts[0] === 'Compendium' ? 5 : 2) };
}

/** A copy of `fixture`'s export into a world whose one Tool shares the hammer's source. */
function copyInto(fixture) {
  const h = makeHarness(fixture);
  const first = exportCurrent(h, FIXTURE_SYSTEM_ID);
  globalThis.foundry.utils.parseUuid = parseUuid;
  const hammer = first.system.tools.find((tool) => tool.id === HAMMER);
  const worldEntityIndex = {
    components: [],
    essences: [],
    tools: [{ id: WORLD_HAMMER, name: 'Hammer', registeredItemUuid: hammer.registeredItemUuid }],
  };
  return prepareForImport(first, 'copy', { worldEntityIndex });
}

test('copy mode: a re-keyed Tool takes its disclosure with it', () => {
  const prepared = copyInto(disclosingFixture());
  assert.equal(
    prepared.system.tools.find((tool) => tool.name === 'Smithing Hammer').id,
    WORLD_HAMMER
  );
  const [recipe] = prepared.recipes;
  assert.deepEqual(recipe.toolIds, [WORLD_HAMMER]);
  assert.deepEqual(recipe.toolDisclosures, { [WORLD_HAMMER]: SHOWN });
  assert.deepEqual(recipe.resultGroups[0].results[0].disclosure, HIDDEN, 'a row keeps its own');
  const reports = prepared.worldScopeReferences.filter((entry) => entry.ownerType === 'recipe');
  assert.deepEqual(reports, []);
});

test('copy mode: two keys landing on one Tool keep the first and report the recipe', () => {
  const other = { openSheet: true };
  const fixture = disclosingFixture([HAMMER, WORLD_HAMMER], {
    [HAMMER]: SHOWN,
    [WORLD_HAMMER]: other,
  });
  const prepared = copyInto(fixture);
  const [recipe] = prepared.recipes;
  assert.deepEqual(recipe.toolDisclosures, { [WORLD_HAMMER]: SHOWN });
  const reports = prepared.worldScopeReferences.filter((entry) => entry.ownerType === 'recipe');
  assert.deepEqual(
    reports.map(({ kind, ownerId, referenceValue }) => ({ kind, ownerId, referenceValue })),
    [
      {
        kind: REFERENCE_KINDS.WORLD_ENTITY_COLLISION,
        ownerId: recipe.id,
        referenceValue: WORLD_HAMMER,
      },
    ]
  );
});
