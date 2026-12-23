import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  HISTORY_KEY,
  ITEM_HTML_PATHS,
  NON_ITEM_UUID_KEYS,
  PROVENANCE_PATHS,
  UUID_KEYS,
  createReferenceClassifier,
  createReferenceRewriter,
} from '../../src/publishing/referenceRewriter.js';
import { exportCurrent, makeHarness } from '../helpers/authoringExportHarness.js';
import { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } from '../helpers/fullAuthoringFixture.js';

const MODULE = 'my-module';
const DOCUMENT_TYPES = new Set(['Item', 'Actor', 'Macro', 'Scene', 'JournalEntry']);

/** The document type each loaded pack holds; a pack of an inactive or absent package is not here. */
const LOADED_PACKS = new Map([
  ['world.stock', 'Item'],
  ['dnd5e.items', 'Item'],
  ['dnd5e.rules', 'JournalEntry'],
  ['addon.items', 'Item'],
]);

/**
 * `foundry.utils.parseUuid` as V14 answers it: no pack id (the pack is in the answered `uuid`),
 * and an untyped UUID into a pack that is not loaded has an undefined `documentType`.
 */
function parseUuid(uuid) {
  const parts = uuid.split('.');
  if (parts[0] === 'Compendium') {
    if (parts.length < 4) return { uuid };
    const rest = parts.slice(3);
    if (!DOCUMENT_TYPES.has(rest[0])) {
      const documentType = LOADED_PACKS.get(`${parts[1]}.${parts[2]}`);
      return { uuid, documentType, documentId: rest[0], embedded: rest.slice(1) };
    }
    const [documentType, documentId, ...embedded] = rest;
    return embedded.length % 2 === 0 ? { uuid, documentType, documentId, embedded } : null;
  }
  if (!DOCUMENT_TYPES.has(parts[0]) || !parts[1]) return { uuid };
  const [documentType, documentId, ...embedded] = parts;
  return embedded.length % 2 === 0 ? { uuid, documentType, documentId, embedded } : null;
}

const MISSING_ID = 'AbCdEfGh12345678';
const KNOWN_ITEMS = new Set([
  'Item.iron',
  'Item.herb',
  'Item.self',
  'Item.old',
  'Compendium.world.stock.Item.gem',
  'Compendium.dnd5e.items.Item.sword',
  'Compendium.addon.items.Item.charm',
]);

const PACKAGES = {
  dnd5e: { state: 'active', type: 'system' },
  addon: { state: 'active', type: 'module' },
  sleepy: { state: 'inactive', type: 'module' },
};

const seams = {
  parseUuid,
  resolve: (uuid) => (KNOWN_ITEMS.has(uuid) ? { uuid } : null),
  packageState: (name) => PACKAGES[name] ?? { state: 'uninstalled', type: 'module' },
};

const target = (pack, id) => `Compendium.${MODULE}.${pack}.Item.${id}`;
const STABLE = {
  'Item.iron': target('a-items', 'IRONIRONIRONIRON'),
  'Item.herb': target('shared-items', 'HERBHERBHERBHERB'),
  'Item.self': target('a-items', 'SELFSELFSELFSELF'),
  'Item.old': target('a-items', 'OLDOLDOLDOLDOLDO'),
  'Compendium.world.stock.Item.gem': target('a-items', 'GEMGEMGEMGEMGEMG'),
};
const IRON = STABLE['Item.iron'];
const HERB = STABLE['Item.herb'];
const GEM = STABLE['Compendium.world.stock.Item.gem'];

const classify = createReferenceClassifier(seams);
const packagedTarget = (canonical) => STABLE[canonical] ?? null;

function rewrite(value, options = {}) {
  return createReferenceRewriter({ classify, packagedTarget, ...options })(value);
}

function only(result) {
  assert.equal(result.references.length, 1);
  return result.references[0];
}

test('each class is assigned from the seams', () => {
  const cases = [
    ['Item.iron', 'packaged', undefined],
    ['Compendium.world.stock.Item.gem', 'packaged', undefined],
    ['Compendium.world.stock.gem', 'packaged', undefined],
    ['Compendium.dnd5e.items.Item.sword', 'external', undefined],
    ['Compendium.addon.items.Item.charm', 'external', undefined],
    ['Compendium.dnd5e.rules.JournalEntry.j1', 'external', undefined],
    ['Macro.m1', 'sourceWorldOnly', 'worldDocument'],
    ['Actor.a1.Item.i1', 'sourceWorldOnly', 'embeddedActorItem'],
    ['Compendium.world.stock.Actor.a1', 'sourceWorldOnly', 'compendiumNonItem'],
    ['Item.deleted', 'unresolved', 'unresolvedItem'],
    ['Compendium.dnd5e.items.Item.missing', 'unresolved', 'unresolvedItem'],
    ['Compendium.gone.items.Item.relic', 'unresolved', 'packageUninstalled'],
    ['Compendium.sleepy.items.Item.dozing', 'unresolved', 'packageInactive'],
    ['Compendium.sleepy.rules.JournalEntry.j1', 'unresolved', 'packageInactive'],
    ['Compendium.sleepy.items.dozing', 'unresolved', 'packageInactive'],
    ['Compendium.gone.items.relic', 'unresolved', 'packageUninstalled'],
    ['not a uuid', 'unresolved', 'malformedUuid'],
    ['Compendium.addon.absent.thing', 'unresolved', 'malformedUuid'],
  ];
  for (const [uuid, cls, code] of cases) {
    const found = classify(uuid);
    assert.equal(found.cls, cls, uuid);
    assert.equal(found.code, code, uuid);
  }
});

test('an inactive package carries enable-the-module guidance', () => {
  assert.equal(classify('Compendium.sleepy.items.dozing').guidance, 'enableModule');
  assert.equal(classify('Compendium.gone.items.relic').guidance, 'installPackage');
});

test('a packaged value is rewritten and an external one is kept and declares its owner', () => {
  const result = rewrite({
    originItemUuid: 'Item.iron',
    registeredItemUuid: 'Compendium.addon.items.Item.charm',
    itemUuid: 'Compendium.dnd5e.items.Item.sword',
  });
  assert.deepEqual(result.value, {
    originItemUuid: IRON,
    registeredItemUuid: 'Compendium.addon.items.Item.charm',
    itemUuid: 'Compendium.dnd5e.items.Item.sword',
  });
  assert.deepEqual(result.externalPackages, [
    { id: 'addon', type: 'module' },
    { id: 'dnd5e', type: 'system' },
  ]);
  assert.deepEqual(result.packagedItemUuids, ['Item.iron']);
  assert.deepEqual(result.blockers, []);
});

test('an embedded suffix is kept on a rewritten reference', () => {
  const suffix = '.ActiveEffect.fx1';
  const result = rewrite({ originItemUuid: `Item.iron${suffix}` });
  assert.equal(result.value.originItemUuid, `${IRON}${suffix}`);
  assert.equal(only(result).canonical, 'Item.iron');
});

test('sourceWorldOnly values are kept and warn', () => {
  const input = { sceneUuid: 'Scene.s1', macroUuid: 'Macro.m1' };
  const result = rewrite(input);
  assert.deepEqual(result.value, input);
  assert.deepEqual(
    result.warnings.map((entry) => entry.code),
    ['worldDocument', 'worldDocument']
  );
  assert.deepEqual(result.blockers, []);
});

test('a malformed value blocks under an Item key and only warns under a non-Item key', () => {
  const garbage = 'not a uuid';
  const itemKey = rewrite({ itemUuid: garbage });
  assert.deepEqual(
    itemKey.blockers.map((entry) => entry.code),
    ['malformedUuid']
  );
  for (const key of NON_ITEM_UUID_KEYS) {
    const result = rewrite({ [key]: garbage });
    assert.deepEqual(result.blockers, [], key);
    assert.equal(only(result).code, 'malformedUuid', key);
    assert.equal(result.value[key], garbage);
  }
});

test('an unresolved Item blocks, and an inactive package says to enable the module', () => {
  const result = rewrite({
    registeredItemUuid: 'Item.deleted',
    itemUuid: 'Compendium.sleepy.items.dozing',
    sourceItemUuid: 'Compendium.gone.items.Item.relic',
  });
  assert.deepEqual(
    result.blockers.map((entry) => [entry.code, entry.guidance]),
    [
      ['packageInactive', 'enableModule'],
      ['unresolvedItem', undefined],
      ['packageUninstalled', 'installPackage'],
    ]
  );
  assert.equal(result.value.registeredItemUuid, 'Item.deleted');
});

test('a packaged reference the builder has no target for blocks', () => {
  const result = rewrite({ itemUuid: 'Item.herb' }, { packagedTarget: () => null });
  assert.equal(only(result).code, 'packagedTargetMissing');
  assert.equal(result.blockers.length, 1);
});

test('a scan pass reports packaged references and rewrites nothing', () => {
  const scan = createReferenceRewriter({ classify });
  const input = { itemUuid: 'Item.iron', x: { macroUuid: 'Macro.m' } };
  const result = scan(input);
  assert.deepEqual(result.value, input);
  assert.deepEqual(result.packagedItemUuids, ['Item.iron']);
});

test('a self reference is rewritten but excluded from the report and the packaged set', () => {
  const me = '{me}';
  const html = `@UUID[Item.self]${me} and @UUID[Item.iron]`;
  const suffix = '.ActiveEffect.x';
  const result = rewrite(
    {
      system: { description: { value: html } },
      flags: { core: { sourceId: 'Item.self' } },
      effects: [{ origin: `Item.self${suffix}` }],
      originItemUuid: 'Item.self',
    },
    { selfUuids: ['Item.self'], htmlPaths: ITEM_HTML_PATHS, provenancePaths: PROVENANCE_PATHS }
  );
  assert.equal(
    result.value.system.description.value,
    `@UUID[${STABLE['Item.self']}]${me} and @UUID[${IRON}]`
  );
  assert.equal(result.value.flags.core.sourceId, STABLE['Item.self']);
  assert.equal(result.value.effects[0].origin, `${STABLE['Item.self']}${suffix}`);
  assert.equal(result.value.originItemUuid, STABLE['Item.self']);
  assert.ok(result.references.every((entry) => entry.canonical !== 'Item.self'));
  assert.deepEqual(result.packagedItemUuids, ['Item.iron']);
});

test('UUID-shaped prose and unlisted keys are never rewritten', () => {
  const input = {
    name: 'Item.iron',
    description: '@UUID[Item.iron]',
    notes: ['Item.iron', 'Macro.m1'],
    nested: { label: 'Compendium.dnd5e.items.Item.sword', itemUuidNote: 'Item.herb' },
    flags: { core: { sourceId: 'Item.iron' } },
  };
  const result = rewrite(input);
  assert.deepEqual(result.value, input);
  assert.deepEqual(result.references, []);
});

test('a provenance value is rewritten, kept or dropped with a warning and never blocks', () => {
  const input = {
    flags: { core: { sourceId: 'Item.iron' } },
    _stats: {
      compendiumSource: 'Compendium.addon.items.Item.charm',
      duplicateSource: 'Item.deleted',
    },
    effects: [{ origin: 'Macro.m1' }, { origin: 'Item.deleted' }, { origin: '' }],
  };
  const result = rewrite(input, { provenancePaths: PROVENANCE_PATHS });
  assert.equal(result.value.flags.core.sourceId, IRON);
  assert.equal(result.value._stats.compendiumSource, 'Compendium.addon.items.Item.charm');
  assert.ok(!('duplicateSource' in result.value._stats));
  assert.deepEqual(result.value.effects, [{}, {}, { origin: '' }]);
  assert.deepEqual(result.blockers, []);
  assert.deepEqual(result.externalPackages, []);
  assert.equal(result.warnings.length, 3);
  assert.deepEqual(result.packagedItemUuids, []);
});

test('a provenance value with no packaged target is dropped with its own code', () => {
  const result = rewrite(
    { flags: { core: { sourceId: 'Item.herb' } } },
    { provenancePaths: PROVENANCE_PATHS, packagedTarget: () => null }
  );
  assert.deepEqual(result.value, { flags: { core: {} } });
  assert.equal(only(result).code, 'provenanceNotPackaged');
  assert.deepEqual(result.blockers, []);
});

test('each literal HTML path is walked', () => {
  const html = '<p>@UUID[Item.herb]</p>';
  const inputs = [
    { system: { description: { value: html } } },
    { system: { description: { chat: html } } },
    { system: { unidentified: { description: html } } },
    { effects: [{ description: html }] },
  ];
  for (const input of inputs) {
    const result = rewrite(input, { htmlPaths: ITEM_HTML_PATHS });
    assert.equal(only(result).uuid, 'Item.herb', JSON.stringify(input));
    assert.ok(JSON.stringify(result.value).includes(HERB), JSON.stringify(input));
  }
});

function linkedHtml(html, options = {}) {
  const result = rewrite(
    { system: { description: { value: html } } },
    { htmlPaths: ITEM_HTML_PATHS, ...options }
  );
  return { text: result.value.system.description.value, result };
}

test('links in HTML fields are rewritten by form and keep their labels and anchors', () => {
  const label = '{Herb}';
  const anchor = '#intro';
  const suffix = '.ActiveEffect.fx';
  const options = ' inline caption="x"';
  const cases = [
    [`@UUID[Item.herb]${label}`, `@UUID[${HERB}]${label}`],
    [`@UUID[Item.herb${anchor}]`, `@UUID[${HERB}${anchor}]`],
    [`@UUID[Item.herb${suffix}]`, `@UUID[${HERB}${suffix}]`],
    [`@Embed[Item.herb${options}]`, `@Embed[${HERB}${options}]`],
    [`@Embed[uuid=Item.herb${options}]`, `@Embed[uuid=${HERB}${options}]`],
    [`@Embed[inline Item.herb caption="a b"]`, `@Embed[inline ${HERB} caption="a b"]`],
    [`@embed[Item.herb]`, `@embed[${HERB}]`],
    [`@Compendium[world.stock.Item.gem]${label}`, `@UUID[${GEM}]${label}`],
    [`@Item[Item.herb${anchor}]`, `@Item[Item.herb${anchor}]`],
  ];
  for (const [html, expected] of cases) assert.equal(linkedHtml(html).text, expected, html);
});

test('a legacy world link by id is rewritten with its anchor', () => {
  const known = createReferenceClassifier({
    ...seams,
    resolve: (uuid) => (uuid === `Item.${MISSING_ID}` ? {} : seams.resolve(uuid)),
  });
  const id = MISSING_ID;
  const name = '{Name}';
  const targetOf = () => 'Compendium.my-module.a-items.Item.LEGACYLEGACY0001';
  const { text } = linkedHtml(`@Item[${id}#top]${name}`, {
    classify: known,
    packagedTarget: targetOf,
  });
  assert.equal(text, `@UUID[${targetOf()}#top]${name}`);
});

test('relative, external and unreported links stay and are classified', () => {
  const kept = [
    '@UUID[.ActiveEffect.fx1]',
    '@Embed[.ActiveEffect.fx1]',
    '@UUID[Compendium.dnd5e.items.Item.sword]{Sword}',
    '@Compendium[dnd5e.items.sword]',
    '@Actor[a1]',
    '@PlaylistSound[s1]',
    '@UUID[Macro.m1]',
    '@Combat[c1] @Adventure[a] @User[u]',
  ];
  const { text, result } = linkedHtml(kept.join(' '));
  assert.equal(text, kept.join(' '));
  assert.deepEqual(
    result.references.map((entry) => [entry.cls, entry.uuid]),
    [
      ['sourceWorldOnly', 'Actor.a1'],
      ['external', 'Compendium.dnd5e.items.Item.sword'],
      ['external', 'Compendium.dnd5e.items.sword'],
      ['sourceWorldOnly', 'Macro.m1'],
      ['sourceWorldOnly', 'PlaylistSound.s1'],
    ]
  );
  assert.deepEqual(result.blockers, []);
});

test('a single-segment relative link warns because its sibling is re-identified', () => {
  const { text, result } = linkedHtml('@UUID[.sibling] and @Embed[.sibling inline]');
  assert.equal(text, '@UUID[.sibling] and @Embed[.sibling inline]');
  assert.deepEqual(
    result.warnings.map((entry) => entry.code),
    ['relativeSiblingLink', 'relativeSiblingLink']
  );
});

test('a missing Item link by id blocks and the text is kept', () => {
  const html = `@Item[${MISSING_ID}] and @UUID[Item.deleted] and @Embed[uuid=Item.deleted]`;
  const { text, result } = linkedHtml(html);
  assert.equal(text, html);
  assert.equal(result.blockers.length, 3);
});

test('a legacy link by name warns unless the seam resolves it', () => {
  const html = '@Item[Iron Ingot]{x} @Compendium[world.stock.Iron Ingot#top]';
  const warned = linkedHtml(html);
  assert.equal(warned.text, html);
  assert.deepEqual(warned.result.blockers, []);
  assert.deepEqual(
    warned.result.warnings.map((entry) => [entry.code, entry.guidance]),
    [
      ['legacyNameLink', 'relinkAsUuid'],
      ['legacyNameLink', 'relinkAsUuid'],
    ]
  );
  const calls = [];
  const resolveLegacy = (type, packId, name) => {
    calls.push([type, packId, name]);
    return 'Item.herb';
  };
  const resolved = linkedHtml(html, { resolveLegacy });
  const x = '{x}';
  assert.equal(resolved.text, `@UUID[${HERB}]${x} @UUID[${HERB}#top]`);
  assert.deepEqual(calls, [
    ['Item', null, 'Iron Ingot'],
    ['Compendium', 'world.stock', 'Iron Ingot'],
  ]);
});

test('history values are rewritten, kept or dropped with a warning and never block', () => {
  const kept = 'Compendium.addon.items.Item.charm';
  const result = rewrite({
    [HISTORY_KEY]: [
      'Item.old',
      'Item.old',
      kept,
      'Item.deleted',
      'Macro.m1',
      'Compendium.sleepy.items.Item.dozing',
      '',
    ],
  });
  assert.deepEqual(result.value[HISTORY_KEY], [STABLE['Item.old'], kept]);
  assert.deepEqual(result.blockers, []);
  assert.deepEqual(
    result.references.map((entry) => [entry.underlying, entry.outcome]),
    [
      ['packaged', 'rewritten'],
      ['packaged', 'rewritten'],
      ['external', 'kept'],
      ['unresolved', 'dropped'],
      ['sourceWorldOnly', 'dropped'],
      ['unresolved', 'dropped'],
    ]
  );
  assert.equal(result.warnings.length, 3);
  assert.ok(result.warnings.every((entry) => entry.cls === 'history'));
  assert.deepEqual(result.externalPackages, [{ id: 'addon', type: 'module' }]);
  assert.deepEqual(result.packagedItemUuids, []);
  assert.deepEqual(result.aliasPackagedItemUuids, ['Item.old']);
});

test('an alias never forces packaging: a scan then a rewrite pass drops it with its own code', () => {
  const input = { [HISTORY_KEY]: ['Item.herb'], itemUuid: 'Item.iron' };
  const scan = createReferenceRewriter({ classify })(input);
  assert.deepEqual(scan.packagedItemUuids, ['Item.iron']);
  assert.deepEqual(scan.aliasPackagedItemUuids, ['Item.herb']);
  assert.deepEqual(scan.value, input);
  const pass = rewrite(input, {
    packagedTarget: (canonical) => (canonical === 'Item.iron' ? IRON : null),
  });
  assert.deepEqual(pass.value, { [HISTORY_KEY]: [], itemUuid: IRON });
  const dropped = pass.warnings.find((entry) => entry.cls === 'history');
  assert.equal(dropped.code, 'aliasNotPackaged');
  assert.deepEqual(pass.blockers, []);
  const again = rewrite(input, { packagedTarget });
  assert.deepEqual(again.value[HISTORY_KEY], [HERB]);
});

test('output does not depend on member or reference order', () => {
  const entries = [
    ['originItemUuid', 'Item.iron'],
    ['registeredItemUuid', 'Compendium.addon.items.Item.charm'],
    ['sceneUuid', 'Scene.s1'],
    ['itemUuid', 'Item.deleted'],
    ['macroUuid', 'Macro.m1'],
  ];
  const forward = rewrite(Object.fromEntries(entries));
  const backward = rewrite(Object.fromEntries(entries.toReversed()));
  assert.deepEqual(backward.references, forward.references);
  assert.deepEqual(backward.externalPackages, forward.externalPackages);
  assert.deepEqual(backward.blockers, forward.blockers);
  assert.deepEqual(backward.value, forward.value);
});

test('seams that throw classify as unresolved instead of throwing', () => {
  const boom = () => {
    throw new Error('boom');
  };
  const throwing = createReferenceClassifier({
    parseUuid: boom,
    resolve: boom,
    packageState: boom,
  });
  assert.equal(throwing('Item.iron').code, 'malformedUuid');
  const resolving = createReferenceClassifier({ ...seams, resolve: boom });
  assert.equal(resolving('Item.iron').code, 'unresolvedItem');
});

test('a `__proto__` member of the source is copied, not applied', () => {
  const source = JSON.parse('{"__proto__": {"itemUuid": "Item.iron"}, "itemUuid": "Item.herb"}');
  const result = rewrite(source);
  assert.equal(Object.getPrototypeOf(result.value), Object.prototype);
  assert.equal(result.value.itemUuid, HERB);
});

/** The full fixture, with every key of the table added at the path the export carries it. */
function maximalPayload() {
  const fixture = buildFullAuthoringFixture();
  const { system, recipes } = fixture;
  system.essenceDefinitions[0].sourceItemUuid = 'Item.essence';
  system.essenceDefinitions[0].propertyMacroUuid = 'Macro.essence';
  system.craftingCheck.macroUuid = 'Macro.check';
  system.craftingCheck.evaluation = {
    additionalDice: {
      enabled: true,
      source: 'macro',
      readMacroUuid: 'Macro.r',
      spendMacroUuid: 'Macro.s',
    },
  };
  system.teaserConfig = {
    enabled: true,
    fragments: [{ id: 'f1', name: 'F', linkedItemUuid: 'Item.fragment', recipeIds: [] }],
  };
  system.components[0].aliasItemUuids = ['Item.superseded'];
  const result = {
    id: 'r1',
    componentId: 'comp-ore',
    quantity: 1,
    propertyMacroUuid: 'Macro.result',
  };
  system.components[1].salvage.resultGroups[0].results = [result];
  recipes[0].linkedRecipeItemUuid = 'Item.recipeItem';
  return exportCurrent(makeHarness(fixture), FIXTURE_SYSTEM_ID);
}

/** Every `*Uuid` / `*Uuids` key found anywhere in `node`. */
function uuidKeysIn(node, found = new Set()) {
  if (Array.isArray(node)) for (const child of node) uuidKeysIn(child, found);
  else if (node && typeof node === 'object') {
    for (const [key, child] of Object.entries(node)) {
      if (/Uuids?$/.test(key)) found.add(key);
      uuidKeysIn(child, found);
    }
  }
  return found;
}

test('the key table and the UUID keys of a maximal export payload are the same set', () => {
  const found = uuidKeysIn(maximalPayload());
  const table = new Set([...UUID_KEYS, HISTORY_KEY]);
  assert.deepEqual(found.difference(table), new Set(), 'a key outside the table leaks a UUID');
  assert.deepEqual(table.difference(found), new Set(), 'a table key the payload no longer carries');
});

test('a maximal export payload rewrites every Item reference and leaves no source Item UUID', () => {
  const payload = maximalPayload();
  const items = new Map();
  const world = {
    parseUuid,
    resolve: () => ({}),
    packageState: seams.packageState,
  };
  const targetFor = (canonical) => {
    if (!items.has(canonical)) items.set(canonical, target('a-items', `Doc${items.size}`));
    return items.get(canonical);
  };
  const result = createReferenceRewriter({
    classify: createReferenceClassifier(world),
    packagedTarget: targetFor,
  })(payload);
  const serialized = JSON.stringify(result.value);
  for (const canonical of items.keys()) {
    assert.ok(!serialized.includes(`"${canonical}"`), canonical);
  }
  assert.equal(
    items.size,
    result.packagedItemUuids.length + result.aliasPackagedItemUuids.length,
    'only reported Items reach the target seam'
  );
  assert.ok(result.aliasPackagedItemUuids.length > 0, 'the alias is a packaged reference');
  assert.deepEqual(result.blockers, []);
  assert.ok(result.warnings.some((entry) => entry.code === 'worldDocument'));
  const mapping = payload.travelConfig.realms[0].sceneMappings[0];
  assert.deepEqual(result.value.travelConfig.realms[0].sceneMappings[0], mapping);
});
