/** RequirementRail over an All-of option: one tile joining its parts, counted by parts met. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { buildRequirementSlots } from '../../src/ui/svelte/util/requirementSlots.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  alternativesIn,
  REQUIREMENT_RAIL_HARNESS,
  nameOf,
  tilesIn,
} from '../helpers/requirementRailHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const SLOTS = 'FABRICATE.App.Crafting.Slots';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-requirement-rail-all-of-',
  ...REQUIREMENT_RAIL_HARNESS,
});

const PARTS = [
  { name: 'Oak Haft', satisfied: true },
  { name: 'Leather Strip', satisfied: false },
];
const BUNDLE = {
  groupId: 'g-bundle',
  name: 'Oak Haft + Leather Strip',
  spokenName: 'Oak Haft and Leather Strip',
  description: '1x Oak Haft + 1x Leather Strip',
  isAllOf: true,
  parts: PARTS,
  have: 1,
  need: 2,
  satisfied: false,
  hasChoice: true,
  choiceCount: 2,
};
const optionOf = (extra) => ({
  optionIndex: 0,
  isAllOf: true,
  name: BUNDLE.name,
  spokenName: BUNDLE.spokenName,
  parts: PARTS,
  have: 1,
  need: 2,
  satisfied: false,
  ...extra,
});
const CHOICE = {
  kind: 'option',
  groupId: 'g-bundle',
  groupName: 'Grip',
  selectedOptionIndex: 0,
  options: [
    optionOf({}),
    optionOf({
      optionIndex: 1,
      name: 'Bone Grip',
      isAllOf: false,
      parts: [],
      have: 1,
      need: 1,
      satisfied: true,
    }),
  ],
};

function mountBundle(state = BUNDLE, props = {}) {
  return harness.mount({
    slots: buildRequirementSlots({ ingredientStates: [state] }, { chosenGroupIds: ['g-bundle'] }),
    choices: [CHOICE],
    openSlotId: 'g-bundle',
    ...props,
  });
}

const pipOf = (element) => element.querySelector('.fab-slot-pip').textContent.trim();

describe('RequirementRail over an All-of option', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  after(async () => {
    restoreI18n?.();
    await harness.teardown();
  });
  afterEach(harness.remount);

  it('draws one tile with the joined name, the layer glyph and a parts-met pip', async () => {
    const target = await mountBundle();
    const [tile] = tilesIn(target);

    assert.equal(tilesIn(target).length, 1);
    assert.equal(tile.getAttribute('title'), BUNDLE.description);
    assert.ok(tile.textContent.includes(BUNDLE.name));
    assert.ok(tile.querySelector('i.fa-layer-group'), 'the fixed glyph stands for the bundle');
    assert.equal(pipOf(tile), localized(`${SLOTS}.AllOfPartsPip`, { met: 1, total: 2 }));
  });

  it('names the tile by its parts spoken with "and", short while any part is', async () => {
    const target = await mountBundle();
    assert.equal(
      nameOf(tilesIn(target)[0]),
      localized(`${SLOTS}.AllOfTileShort`, { name: BUNDLE.spokenName, met: 1, total: 2 })
    );
    const met = await mountBundle({
      ...BUNDLE,
      have: 2,
      satisfied: true,
      parts: PARTS.map((part) => ({ ...part, satisfied: true })),
    });
    assert.equal(
      nameOf(tilesIn(met)[0]),
      localized(`${SLOTS}.AllOfTileMet`, { name: BUNDLE.spokenName, met: 2, total: 2 })
    );
  });

  it('offers a short All-of alternative that stays pressable and selected', async () => {
    const target = await mountBundle();
    const [bundle, bone] = alternativesIn(target);
    const press = bundle.querySelector('button');

    assert.equal(bundle.getAttribute('data-alternative-state'), 'short');
    assert.equal(bone.getAttribute('data-alternative-state'), 'met');
    assert.equal(bundle.getAttribute('title'), BUNDLE.name);
    assert.equal(press.disabled, false);
    assert.equal(press.getAttribute('aria-pressed'), 'true');
    assert.equal(pipOf(bundle), localized(`${SLOTS}.AllOfPartsPip`, { met: 1, total: 2 }));
  });

  it('chooses the short All-of by its option index when it is pressed', async () => {
    const chosen = [];
    const target = await mountBundle(BUNDLE, {
      onChooseOption: (groupId, choice) => {
        chosen.push([groupId, choice]);
      },
    });
    alternativesIn(target)[0].querySelector(':scope button').click();

    assert.deepEqual(chosen, [[BUNDLE.groupId, { optionIndex: 0 }]]);
  });
});
