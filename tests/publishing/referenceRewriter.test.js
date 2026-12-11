import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  HISTORY_KEY,
  ITEM_HTML_PATHS,
  ITEM_UUID_PATHS,
  UUID_KEYS,
  createReferenceClassifier,
  createReferenceRewriter,
} from '../../src/publishing/referenceRewriter.js';
import { exportCurrent, makeHarness } from '../helpers/authoringExportHarness.js';
import { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } from '../helpers/fullAuthoringFixture.js';

const MODULE = 'my-module';
const DOCUMENT_TYPES = new Set(['Item', 'Actor', 'Macro', 'Scene', 'JournalEntry']);

/** A parseUuid seam over `World.Type.id`, `Type.id.<embedded>` and `Compendium.<scope>.<pack>.[Type.]id`. */
function parseUuid(uuid) {
  const parts = uuid.split('.');
  if (parts[0] === 'Compendium') {
    const packId = `${parts[1]}.${parts[2]}`;
    const rest = parts.slice(3);
    if (rest.length === 0) return null;
    const typed = DOCUMENT_TYPES.has(rest[0]);
    const [documentType, documentId, ...embedded] = typed ? rest : ['Item', ...rest];
    return { uuid, packId, documentType, documentId, embedded };
  }
  if (!DOCUMENT_TYPES.has(parts[0]) || !parts[1]) return null;
  const [documentType, documentId, ...embedded] = parts;
  return { uuid, packId: null, documentType, documentId, embedded };
}

const KNOWN_ITEMS = new Set([
  'Item.iron',
  'Item.herb',
  'Item.self',
  'Item.old',
  'Compendium.world.stock.Item.gem',
  'Compendium.dnd5e.items.Item.sword',
  'Compendium.addon.items.Item.charm',
  'Compendium.gone.items.Item.relic',
  'Compendium.sleepy.items.Item.dozing',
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

const STABLE = {
  'Item.iron': 'Compendium.my-module.a-items.Item.IRONIRONIRONIRON',
  'Item.herb': 'Compendium.my-module.shared-items.Item.HERBHERBHERBHERB',
  'Item.self': 'Compendium.my-module.a-items.Item.SELFSELFSELFSELF',
  'Item.old': 'Compendium.my-module.a-items.Item.OLDOLDOLDOLDOLDO',
  'Compendium.world.stock.Item.gem': 'Compendium.my-module.a-items.Item.GEMGEMGEMGEMGEMG',
};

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
    ['Compendium.dnd5e.items.Item.sword', 'external', undefined],
    ['Compendium.addon.items.Item.charm', 'external', undefined],
    ['Macro.m1', 'sourceWorldOnly', 'worldDocument'],
    ['Actor.a1.Item.i1', 'sourceWorldOnly', 'embeddedActorItem'],
    ['Compendium.world.stock.Actor.a1', 'sourceWorldOnly', 'compendiumNonItem'],
    ['Item.deleted', 'unresolved', 'unresolvedItem'],
    ['Compendium.gone.items.Item.relic', 'unresolved', 'packageUninstalled'],
    ['Compendium.sleepy.items.Item.dozing', 'unresolved', 'packageInactive'],
    ['not a uuid', 'unresolved', 'malformedUuid'],
  ];
  for (const [uuid, cls, code] of cases) {
    const found = classify(uuid);
    assert.equal(found.cls, cls, uuid);
    assert.equal(found.code, code, uuid);
  }
});

test('a packaged value is rewritten and an external one is kept and declares its owner', () => {
  const result = rewrite({
    originItemUuid: 'Item.iron',
    registeredItemUuid: 'Compendium.addon.items.Item.charm',
    itemUuid: 'Compendium.dnd5e.items.Item.sword',
  });
  assert.deepEqual(result.value, {
    originItemUuid: STABLE['Item.iron'],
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
  const result = rewrite({ originItemUuid: 'Item.iron.ActiveEffect.fx1' });
  assert.equal(result.value.originItemUuid, `${STABLE['Item.iron']}.ActiveEffect.fx1`);
  assert.equal(only(result).canonical, 'Item.iron');
});

test('sourceWorldOnly values are kept and warn', () => {
  const result = rewrite({ sceneUuid: 'Scene.s1', macroUuid: 'Macro.m1' });
  assert.deepEqual(result.value, { sceneUuid: 'Scene.s1', macroUuid: 'Macro.m1' });
  assert.deepEqual(
    result.warnings.map((entry) => entry.code),
    ['worldDocument', 'worldDocument']
  );
  assert.deepEqual(result.blockers, []);
});

test('an unresolved Item blocks, and an inactive package says to enable the module', () => {
  const result = rewrite({
    registeredItemUuid: 'Item.deleted',
    itemUuid: 'Compendium.sleepy.items.Item.dozing',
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

test('a self reference is rewritten but excluded from the report', () => {
  const html = { system: { description: { value: '@UUID[Item.self]{me} and @UUID[Item.iron]' } } };
  const result = rewrite(
    { ...html, flags: { core: { sourceId: 'Item.self' } } },
    { selfUuids: ['Item.self'], htmlPaths: ITEM_HTML_PATHS, uuidPaths: ITEM_UUID_PATHS }
  );
  assert.equal(result.value.flags.core.sourceId, STABLE['Item.self']);
  assert.match(result.value.system.description.value, /^@UUID\[Compendium\.my-module\.a-items/);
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

test('Item-document paths are walked at any array depth', () => {
  const result = rewrite(
    {
      effects: [{ origin: 'Item.iron', description: '<p>@UUID[Item.herb]</p>' }, { origin: '' }],
      _stats: { compendiumSource: 'Item.herb', duplicateSource: null },
    },
    { uuidPaths: ITEM_UUID_PATHS, htmlPaths: ITEM_HTML_PATHS }
  );
  assert.equal(result.value.effects[0].origin, STABLE['Item.iron']);
  assert.equal(result.value.effects[0].description, `<p>@UUID[${STABLE['Item.herb']}]</p>`);
  assert.equal(result.value._stats.compendiumSource, STABLE['Item.herb']);
});

function linkedHtml(html) {
  const field = { system: { description: { value: html } } };
  const result = rewrite(field, { htmlPaths: ITEM_HTML_PATHS });
  return { text: result.value.system.description.value, result };
}

test('links in HTML fields are rewritten by form and keep their labels and anchors', () => {
  const herb = STABLE['Item.herb'];
  const gem = STABLE['Compendium.world.stock.Item.gem'];
  const herbLabel = '{Herb}';
  const gemLabel = '{Gem}';
  const cases = [
    ['@UUID[Item.herb]{Herb}', `@UUID[${herb}]${herbLabel}`],
    ['@UUID[Item.herb#intro]', `@UUID[${herb}#intro]`],
    ['@UUID[Item.herb.ActiveEffect.fx]', `@UUID[${herb}.ActiveEffect.fx]`],
    ['@Embed[Item.herb inline caption="x"]', `@Embed[${herb} inline caption="x"]`],
    ['@Compendium[world.stock.gem]{Gem}', `@UUID[${gem}]${gemLabel}`],
    ['@Compendium[world.stock.Item.gem]', `@UUID[${gem}]`],
    ['@Item[herb]{Herb}', `@UUID[${herb}]${herbLabel}`],
  ];
  for (const [html, expected] of cases) assert.equal(linkedHtml(html).text, expected, html);
});

test('relative, external and world-document links stay and are classified', () => {
  const kept = [
    '@UUID[.fx1]',
    '@Embed[.fx1]',
    '@UUID[Compendium.dnd5e.items.Item.sword]{Sword}',
    '@Compendium[dnd5e.items.sword]',
    '@Actor[a1]',
    '@UUID[Macro.m1]',
  ];
  const { text, result } = linkedHtml(kept.join(' '));
  assert.equal(text, kept.join(' '));
  assert.deepEqual(
    result.references.map((entry) => entry.cls),
    ['sourceWorldOnly', 'external', 'external', 'sourceWorldOnly']
  );
});

test('an unresolved link in HTML blocks and the text is kept', () => {
  const { text, result } = linkedHtml('@Item[missing] and @UUID[Item.deleted]');
  assert.equal(text, '@Item[missing] and @UUID[Item.deleted]');
  assert.equal(result.blockers.length, 2);
});

test('history values are rewritten, kept or dropped with a warning and never block', () => {
  const result = rewrite({
    [HISTORY_KEY]: [
      'Item.old',
      'Item.old',
      'Compendium.addon.items.Item.charm',
      'Item.deleted',
      'Macro.m1',
      'Compendium.sleepy.items.Item.dozing',
      '',
    ],
  });
  assert.deepEqual(result.value[HISTORY_KEY], [
    STABLE['Item.old'],
    'Compendium.addon.items.Item.charm',
  ]);
  assert.deepEqual(result.blockers, []);
  assert.equal(result.warnings.length, 3);
  assert.ok(result.warnings.every((entry) => entry.cls === 'history'));
  assert.deepEqual(result.externalPackages, [{ id: 'addon', type: 'module' }]);
  assert.deepEqual(result.packagedItemUuids, []);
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
  const throwing = createReferenceClassifier({
    parseUuid: () => {
      throw new Error('boom');
    },
    resolve: () => {
      throw new Error('boom');
    },
    packageState: () => {
      throw new Error('boom');
    },
  });
  assert.equal(throwing('Item.iron').code, 'malformedUuid');
  const resolving = createReferenceClassifier({
    ...seams,
    resolve: () => {
      throw new Error('boom');
    },
  });
  assert.equal(resolving('Item.iron').code, 'unresolvedItem');
});

test('a `__proto__` member of the source is copied, not applied', () => {
  const source = JSON.parse('{"__proto__": {"itemUuid": "Item.iron"}, "itemUuid": "Item.herb"}');
  const result = rewrite(source);
  assert.equal(Object.getPrototypeOf(result.value), Object.prototype);
  assert.equal(result.value.itemUuid, STABLE['Item.herb']);
});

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

test('every UUID key of a full export payload is in the key table', () => {
  const payload = exportCurrent(makeHarness(buildFullAuthoringFixture()), FIXTURE_SYSTEM_ID);
  const found = [...uuidKeysIn(payload)];
  assert.ok(found.length >= 6, 'the fixture carries the payload UUID keys');
  const missing = found.filter((key) => !UUID_KEYS.has(key) && key !== HISTORY_KEY);
  assert.deepEqual(missing, [], 'a UUID key outside the table would leak a source-world UUID');
});

test('a full export payload rewrites every Item reference and leaves no source Item UUID', () => {
  const payload = exportCurrent(makeHarness(buildFullAuthoringFixture()), FIXTURE_SYSTEM_ID);
  const items = new Map();
  const world = {
    parseUuid,
    resolve: () => ({}),
    packageState: seams.packageState,
  };
  const target = (canonical) => {
    if (!items.has(canonical))
      items.set(canonical, `Compendium.${MODULE}.a-items.Item.${items.size}`);
    return items.get(canonical);
  };
  const run = createReferenceRewriter({
    classify: createReferenceClassifier(world),
    packagedTarget: target,
  });
  const result = run(payload);
  const serialized = JSON.stringify(result.value);
  assert.ok(!serialized.includes('Compendium.world.items.Item.'), 'no world Item UUID remains');
  assert.ok(serialized.includes(`Compendium.${MODULE}.a-items.Item.`));
  assert.deepEqual(result.blockers, []);
  assert.ok(
    result.warnings.some((entry) => entry.code === 'worldDocument'),
    'scenes are reported'
  );
  assert.equal(result.value.travelConfig.realms[0].sceneMappings[0].sceneUuid, 'Scene.verdant-map');
});
