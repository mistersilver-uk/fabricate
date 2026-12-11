/** The two-system publication fixture the builder tests share. A helper, never a `*.test.js`. */
import { stableDocumentId } from '../../src/publishing/stableIds.js';
import { compareCodePoints as compareStrings } from '../../src/utils/canonicalJson.js';

import { createSeams, sourceItem } from './publicationSeams.js';

export const MODULE_ID = 'my-module';
export const MODULE = {
  id: MODULE_ID,
  title: 'My Module',
  description: 'Two systems',
  authors: 'Ann',
  version: '1.0.0',
  url: '',
};

export const ITEMS = {
  'Item.ore': sourceItem('ore', 'Ore'),
  'Item.herb': sourceItem('herb', 'Herb', {
    system: { description: { value: '<p>Grows near @UUID[Item.gem]{a gem}</p>' } },
  }),
  'Item.book': sourceItem('book', 'Book'),
  'Item.root': sourceItem('root', 'Root'),
  'Item.gem': sourceItem('gem', 'Gem'),
  'Compendium.addon.items.Item.charm': sourceItem('charm', 'Charm'),
};

export const link = (uuid) => ({
  originItemUuid: uuid,
  registeredItemUuid: uuid,
  aliasItemUuids: [],
});
export const scope = (membership = [], entities = []) => ({ entities, defaults: [], membership });
export const member = (entityId, systemId) => ({ entityId, systemId });

export function payloadA() {
  return {
    schemaVersion: 1,
    fabricateVersion: '1.15.0',
    exportedAt: '2026-01-01T00:00:00.000Z',
    system: {
      id: 'sys-a',
      name: 'Alpha',
      exportVersion: '1.0.0',
      components: [
        { id: 'comp-ore', name: 'Ore', ...link('Item.ore') },
        { id: 'comp-herb', name: 'Herb', ...link('Item.herb') },
      ],
      tools: [
        { id: 'tool-sickle', name: 'Sickle', componentId: 'comp-herb', ...link('Item.herb') },
      ],
      essenceDefinitions: [{ id: 'earth', name: 'Earth', sourceComponentId: 'comp-ore' }],
      recipeItemDefinitions: [{ id: 'rb-1', name: 'Book', ...link('Item.book') }],
    },
    recipes: [
      { id: 'r1', name: 'Tonic', resultGroups: [{ id: 'g', results: { 'comp-herb': 1 } }] },
    ],
    gatheringEnvironments: [{ id: 'env', tasks: [{ dropRows: [{ itemUuid: 'Item.root' }] }] }],
    componentScope: scope(
      [member('comp-ore', 'sys-a'), member('comp-herb', 'sys-a')],
      [{ id: 'comp-ore', name: 'Ore', ...link('Item.ore') }]
    ),
    essenceScope: scope(),
    toolScope: scope([member('tool-sickle', 'sys-a')]),
  };
}

export function payloadB() {
  return {
    schemaVersion: 1,
    fabricateVersion: '1.15.0',
    exportedAt: '2026-01-02T00:00:00.000Z',
    system: {
      id: 'sys-b',
      name: 'Beta',
      exportVersion: '2.0.0',
      components: [
        { id: 'comp-ore', name: 'Ore', ...link('Item.ore') },
        { id: 'comp-charm', name: 'Charm', ...link('Compendium.addon.items.Item.charm') },
      ],
      tools: [],
      essenceDefinitions: [],
      recipeItemDefinitions: [{ id: 'rb-2', name: 'Book', ...link('Item.book') }],
    },
    recipes: [],
    gatheringEnvironments: [],
    componentScope: scope([member('comp-ore', 'sys-b'), member('comp-charm', 'sys-b')]),
    essenceScope: scope(),
    toolScope: scope(),
  };
}

export function input(overrides = {}) {
  return {
    module: MODULE,
    systems: [
      { payload: payloadA(), exportVersion: '1.0.0' },
      { payload: payloadB(), exportVersion: '2.0.0' },
    ],
    seams: createSeams({ items: ITEMS }),
    priorRecord: null,
    publishedModuleIds: [],
    installedPackageIds: ['addon'],
    gameSystem: { id: 'dnd5e' },
    coreVersion: '14.365',
    fabricateVersion: '1.15.0',
    publishedAt: '2026-02-01T00:00:00.000Z',
    ...overrides,
  };
}

export const idOf = (kind, key) => stableDocumentId(MODULE_ID, kind, key);
export const uuidOf = (pack, kind, key) =>
  `Compendium.${MODULE_ID}.${pack}.Item.${idOf(kind, key)}`;
export const packIds = (result, pack) =>
  result.publication.items[pack].map(({ _id }) => _id).sort(compareStrings);
export const systemOf = (result, systemId) =>
  result.summary.systems.find((s) => s.systemId === systemId);
export const publishedPayload = (result, systemId) =>
  result.publication.systems.find((s) => s.systemId === systemId).payload;
