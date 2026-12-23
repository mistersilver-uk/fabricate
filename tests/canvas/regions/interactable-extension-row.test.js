/**
 * The stored Extension Interactable: the schema's type choices and `extension` field, its builder,
 * reader and unconfigured rule, the update guard, and the behaviour sheet's field filter.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { parseInteractableSourceUuid } from '../../../src/canvas/interactableResolution.js';
import {
  EXTENSION_SOURCE_UUID,
  EXTENSION_SYSTEM_ID,
} from '../../../src/canvas/regions/extensionInteractableIdentity.js';
import {
  createInteractableBehaviorConfigClass,
  filterInteractableSheetFields,
} from '../../../src/canvas/regions/interactableConfigSheet.js';
import { mayApplyInteractableBehaviorUpdate } from '../../../src/canvas/regions/interactableCreationGuard.js';
import {
  BEHAVIOR_TYPE_CHOICES,
  INTERACTABLE_TYPES,
  buildExtensionBehaviorSystem,
  buildInteractableBehaviorSchema,
  buildInteractableBehaviorSystem,
  isUnconfiguredInteractable,
  readInteractableBehaviorSystem,
} from '../../../src/canvas/regions/interactableRegionFlags.js';
import { interactableSystem } from '../../helpers/interactableFixtures.js';

const IDS = Object.freeze({ providerId: 'fabricate-premium', kind: 'board', entryId: 'b-1' });

function fakeFields() {
  const field = (kind) =>
    class {
      constructor(options = {}) {
        this.kind = kind;
        this.options = options;
      }
    };
  class SchemaField {
    kind = 'SchemaField';
    constructor(fields = {}) {
      this.fields = fields;
    }
  }
  return {
    StringField: field('StringField'),
    BooleanField: field('BooleanField'),
    NumberField: field('NumberField'),
    ObjectField: field('ObjectField'),
    SchemaField,
  };
}

function behaviorOf(system) {
  return { type: 'fabricate.interactable', system, _source: { system } };
}

test('the schema admits the extension type and stores its three ids as nullable strings', () => {
  const schema = buildInteractableBehaviorSchema(fakeFields());
  assert.deepEqual(schema.interactableType.options.choices, [...BEHAVIOR_TYPE_CHOICES]);
  assert.deepEqual([...BEHAVIOR_TYPE_CHOICES], [...INTERACTABLE_TYPES, 'extension']);
  assert.deepEqual([...INTERACTABLE_TYPES], ['tool', 'gatheringTask']);
  assert.equal(schema.extension.kind, 'SchemaField');
  assert.deepEqual(Object.keys(schema.extension.fields), Object.keys(IDS));
  for (const key of Object.keys(IDS)) {
    const options = schema.extension.fields[key].options;
    assert.equal(options.nullable, true, key);
    assert.equal(options.initial, null, key);
  }
});

test('the builder writes the sentinels, no library id, and the given extension ids', () => {
  const system = buildExtensionBehaviorSystem({ extension: IDS, name: ' Guildhall ' });
  assert.equal(system.interactableType, 'extension');
  assert.deepEqual(system.extension, { ...IDS });
  assert.equal(system.sourceUuid, EXTENSION_SOURCE_UUID);
  assert.equal(system.systemId, EXTENSION_SYSTEM_ID);
  assert.deepEqual(
    [system.toolId, system.taskId, system.environmentId, system.node],
    [null, null, null, null]
  );
  assert.equal(system.taskNodeLink, 'linked');
  assert.equal(system.name, 'Guildhall');
  assert.equal(system.state.enabled, true);
  assert.equal(isUnconfiguredInteractable(system), false);
});

test('the builder refuses a missing id, and the library builder still refuses extension', () => {
  for (const key of Object.keys(IDS)) {
    assert.throws(() => buildExtensionBehaviorSystem({ extension: { ...IDS, [key]: ' ' } }), Error);
  }
  assert.throws(
    () => buildInteractableBehaviorSystem({ interactableType: 'extension', sourceUuid: 'x' }),
    Error
  );
});

test('the sentinel source uuid parses as no library source', () => {
  assert.equal(parseInteractableSourceUuid(EXTENSION_SOURCE_UUID), null);
});

test('the reader takes the ids from extension alone and never reads a library id', () => {
  const stored = {
    ...buildExtensionBehaviorSystem({ extension: IDS }),
    toolId: 'tool-1',
    taskId: 'task-1',
    environmentId: 'env-1',
    taskNodeLink: 'unlinked',
    node: { enabled: true, max: 2, current: 2 },
  };
  const view = readInteractableBehaviorSystem(behaviorOf(stored));
  assert.equal(view.interactableType, 'extension');
  assert.deepEqual(view.extension, { ...IDS });
  assert.deepEqual([view.toolId, view.taskId, view.environmentId], [null, null, null]);
  assert.equal(view.taskNodeLink, 'linked');
  assert.equal(view.node, null);
});

test('a tool row reads as before, with no extension key', () => {
  const view = readInteractableBehaviorSystem(behaviorOf(interactableSystem()));
  assert.equal(view.interactableType, 'tool');
  assert.equal(view.toolId, 'tool-1');
  assert.equal(Object.hasOwn(view, 'extension'), false);
});

test('an extension row with any id blank reads as unconfigured', () => {
  for (const key of Object.keys(IDS)) {
    const system = {
      ...buildExtensionBehaviorSystem({ extension: IDS }),
      extension: { ...IDS, [key]: '' },
    };
    const view = readInteractableBehaviorSystem(behaviorOf(system));
    assert.equal(isUnconfiguredInteractable(view), true, key);
  }
});

test('the update guard refuses a move to or from extension, and passes an unchanged resend', () => {
  const tool = behaviorOf(interactableSystem());
  const extension = behaviorOf(buildExtensionBehaviorSystem({ extension: IDS }));
  assert.equal(
    mayApplyInteractableBehaviorUpdate(tool, { system: { interactableType: 'extension' } }),
    false
  );
  assert.equal(
    mayApplyInteractableBehaviorUpdate(extension, { 'system.interactableType': 'tool' }),
    false
  );
  assert.equal(
    mayApplyInteractableBehaviorUpdate(tool, { system: { interactableType: 'gatheringTask' } }),
    true
  );
  assert.equal(
    mayApplyInteractableBehaviorUpdate(extension, {
      system: { interactableType: 'extension', name: 'Renamed' },
    }),
    true
  );
});

test('the update guard refuses a changed extension id and passes the current one', () => {
  const extension = behaviorOf(buildExtensionBehaviorSystem({ extension: IDS }));
  const tool = behaviorOf({ ...interactableSystem(), extension: { providerId: null } });
  assert.equal(
    mayApplyInteractableBehaviorUpdate(extension, { system: { extension: { kind: 'other' } } }),
    false
  );
  assert.equal(
    mayApplyInteractableBehaviorUpdate(tool, { 'system.extension.providerId': 'mod' }),
    false
  );
  assert.equal(
    mayApplyInteractableBehaviorUpdate(extension, { system: { extension: { ...IDS } } }),
    true
  );
  assert.equal(
    mayApplyInteractableBehaviorUpdate(
      { type: 'other', system: {} },
      { system: { interactableType: 'extension' } }
    ),
    true
  );
});

/** A core-sheet node for one schema path, carrying the field facts the template reads. */
function node(fieldPath, extra = {}) {
  return { field: { fieldPath, label: `label:${fieldPath}`, ...extra }, value: null };
}

function coreFieldsets() {
  return [
    { fieldset: true, legend: 'identity', fields: [node('name')] },
    {
      fieldset: true,
      legend: 'system',
      fields: [
        node('system.interactableType', { choices: [...BEHAVIOR_TYPE_CHOICES] }),
        node('system.extension.providerId'),
        node('system.extension.kind'),
        node('system.extension.entryId'),
        node('system.sourceUuid'),
        node('system.toolId'),
        node('system.presentation.promptText'),
      ],
    },
  ];
}

function pathsOf(fieldsets) {
  return fieldsets.flatMap((set) => set.fields.map((entry) => entry.field.fieldPath));
}

test('a tool row sheet drops the extension fields and offers only the library types', () => {
  const fieldsets = filterInteractableSheetFields(coreFieldsets(), interactableSystem());
  assert.deepEqual(pathsOf(fieldsets), [
    'name',
    'system.interactableType',
    'system.sourceUuid',
    'system.toolId',
    'system.presentation.promptText',
  ]);
  const typeField = fieldsets[1].fields[0].field;
  assert.deepEqual([...typeField.choices], [...INTERACTABLE_TYPES]);
  assert.equal(typeField.fieldPath, 'system.interactableType');
  assert.equal(typeField.label, 'label:system.interactableType');
});

test('an extension row sheet omits every identity field and keeps the rest', () => {
  const system = buildExtensionBehaviorSystem({ extension: IDS });
  const fieldsets = filterInteractableSheetFields(coreFieldsets(), system);
  assert.deepEqual(pathsOf(fieldsets), ['name', 'system.presentation.promptText']);
});

test('a fieldset left empty by the filter is dropped', () => {
  const only = [{ fieldset: true, legend: 'x', fields: [node('system.extension.kind')] }];
  assert.equal(filterInteractableSheetFields(only, interactableSystem()).length, 0);
});

test('the registered sheet subclasses the core sheet and filters its fields', () => {
  class CoreSheet {
    constructor(document) {
      this.document = document;
    }
    _getFields() {
      return coreFieldsets();
    }
  }
  const Sheet = createInteractableBehaviorConfigClass(CoreSheet);
  assert.equal(Sheet.prototype instanceof CoreSheet, true);
  assert.equal(Sheet.name, 'FabricateInteractableBehaviorConfig');
  const sheet = new Sheet(behaviorOf(buildExtensionBehaviorSystem({ extension: IDS })));
  assert.deepEqual(pathsOf(sheet._getFields()), ['name', 'system.presentation.promptText']);
});
