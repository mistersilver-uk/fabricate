/** RequirementRail over a band group: a Choose one band of frames, an All-of one frame of tiles. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { buildRequirementSlots } from '../../src/ui/svelte/util/requirementSlots.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  alternativesIn,
  REQUIREMENT_RAIL_HARNESS,
  tilesIn,
} from '../helpers/requirementRailHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const BAND = 'FABRICATE.App.Crafting.Band';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-requirement-rail-all-of-',
  ...REQUIREMENT_RAIL_HARNESS,
});

const part = (name, have, need, extra = {}) => ({ name, have, need, claimedAbove: 0, ...extra });
const OAK = part('Oak Haft', 3, 1);
const STRIP = part('Leather Strip', 5, 2);
const SINEW = part('Sinew', 1, 3);
const BINDER = part('Any binder', 4, 2);
const SILVER = part('Silver', 30, 40, { isCurrency: true, unitLabel: 'sp' });

const option = (optionIndex, parts, satisfied) => ({
  optionIndex,
  isAllOf: parts.length > 1,
  name: parts.map((entry) => entry.name).join(' + '),
  parts,
  satisfied,
});
const BAND_CHOICE = {
  kind: 'option',
  band: true,
  groupId: 'g-grip',
  groupName: 'Grip',
  selectedOptionIndex: 0,
  options: [
    option(0, [OAK, STRIP], true),
    option(1, [BINDER, SINEW], false),
    option(2, [SILVER], false),
  ],
};
const state = (groupId, extra = {}) => ({
  groupId,
  name: groupId,
  have: 1,
  need: 1,
  satisfied: true,
  hasChoice: true,
  choiceCount: 3,
  ...extra,
});
const FIXED = { name: 'Charcoal', have: 4, need: 1, satisfied: true };

function mountRail({ choices = [BAND_CHOICE], states = [FIXED, state('g-grip')], ...props } = {}) {
  const craftability = { ingredientStates: states, ingredientChoices: choices };
  return harness.mount({ slots: buildRequirementSlots(craftability), choices, ...props });
}

const framesIn = (target) => [...target.querySelectorAll('[data-choice-band-frame]')];
const footOf = (frame) => frame.querySelector('[data-choice-band-foot]').textContent;

describe('RequirementRail over a band group', () => {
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

  it('draws the group as a band of frames and no slot tile, under the fixed region', async () => {
    const target = await mountRail();

    assert.deepEqual(
      tilesIn(target).map((tile) => tile.dataset.requirementSlot),
      ['requirement-0'],
      'the band group draws no tile in the slot row'
    );
    const band = target.querySelector('[data-requirement-band="g-grip"][role="radiogroup"]');
    assert.equal(
      band.getAttribute('aria-label'),
      localized(`${BAND}.TitleNamed`, { group: 'Grip' })
    );
    assert.equal(framesIn(target).length, 3);
    assert.ok(target.textContent.includes(localized(`${BAND}.Fixed`)));
  });

  it('heads the fixed region and the band alike, each through KickerHeading', async () => {
    const target = await mountRail();
    const headings = [...target.querySelectorAll('.fab-region-heading')].map((heading) => [
      heading.querySelector('.fab-kicker')?.textContent.trim(),
      Boolean(heading.querySelector('.fab-region-heading-hint')),
    ]);
    assert.deepEqual(
      headings[0],
      [localized('FABRICATE.App.Crafting.Slots.Title'), true],
      'the rail heads its card with its hint beside it'
    );
    assert.deepEqual(headings[1], [localized(`${BAND}.Fixed`), true]);
    assert.ok(target.querySelector('[data-requirement-rail-region].fab-region-heading'));
    assert.ok(
      target.querySelector(
        ':scope [data-requirement-band="g-grip"] .fab-region-heading .fab-kicker'
      ),
      'the band heads itself through KickerHeading'
    );
  });

  it('draws an All-of as one frame of a tile per part, its pips spare over needed', async () => {
    const target = await mountRail();
    const [allOf] = framesIn(target);
    const pips = [...allOf.querySelectorAll('.fab-slot-pip')].map((pip) => pip.textContent);

    assert.deepEqual(pips, ['3/1', '5/2']);
    assert.equal(allOf.querySelectorAll('.fab-choice-band-join').length, 1);
  });

  it('opens on the solver default pick, read as chosen from the first paint', async () => {
    const target = await mountRail();
    const [chosen, short] = framesIn(target);

    assert.equal(chosen.getAttribute('aria-checked'), 'true');
    assert.equal(footOf(chosen).trim(), localized(`${BAND}.Chosen`));
    assert.equal(short.getAttribute('aria-checked'), 'false');
  });

  it('names a short frame first short part, each tile by its own have and need', async () => {
    const target = await mountRail();
    const short = framesIn(target)[1];
    const tiles = [...short.querySelectorAll('[data-slot-state]')];

    assert.deepEqual(
      tiles.map((tile) => tile.dataset.slotState),
      ['met', 'short'],
      'the binder reads met and the sinew short'
    );
    assert.ok(footOf(short).includes(localized(`${BAND}.NeedMore`, { count: 2, name: 'Sinew' })));
    assert.ok(!short.hasAttribute('aria-disabled'));
  });

  it('states a currency part foot in its unit', async () => {
    const target = await mountRail();
    const silver = framesIn(target)[2];
    assert.ok(
      footOf(silver).includes(
        localized(`${BAND}.NeedMoreCurrency`, { count: 10, unit: 'sp', name: 'Silver' })
      )
    );
  });

  it('counts a coin part taken by the rows above in its unit', async () => {
    const coin = { ...SILVER, have: 50, claimedAbove: 20 };
    const choices = [
      { ...BAND_CHOICE, options: [option(0, [OAK], true), option(2, [coin], false)] },
    ];
    const target = await mountRail({ choices });
    const detail = framesIn(target)[1].querySelector('.fab-choice-band-foot-detail');
    assert.equal(
      detail.textContent.trim(),
      localized(`${BAND}.UsedAboveCurrency`, { count: 20, unit: 'sp' })
    );
  });

  it('chooses a short frame by its option index and announces the choice', async () => {
    const chosen = [];
    const target = await mountRail({
      onChooseOption: (groupId, choice) => {
        chosen.push([groupId, choice]);
      },
    });
    framesIn(target)[1].click();
    await Promise.resolve();

    assert.deepEqual(chosen, [['g-grip', { optionIndex: 1 }]]);
    assert.equal(
      target.querySelector('[data-requirement-rail-live]').textContent.trim(),
      localized(`${BAND}.Announce`, { n: 2, group: 'Grip' })
    );
  });

  it('keeps a mixed group slot and chooser, an All-of among its alternatives', async () => {
    const mixed = {
      ...BAND_CHOICE,
      band: false,
      groupId: 'g-mixed',
      options: [
        option(0, [OAK, STRIP], true),
        { optionIndex: 1, name: 'Any binder', satisfied: true },
      ],
    };
    const target = await mountRail({
      choices: [mixed],
      states: [state('g-mixed', { choiceCount: 2 })],
      openSlotId: 'g-mixed',
    });

    assert.ok(!target.querySelector('[data-choice-band]'), 'a mixed group draws no band');
    assert.deepEqual(
      tilesIn(target).map((tile) => tile.dataset.requirementSlot),
      ['g-mixed']
    );
    assert.equal(alternativesIn(target).length, 2);
    assert.ok(alternativesIn(target)[0].querySelector('i.fa-layer-group'));
  });

  it('draws a one-option All-of as a fixed slot per part', async () => {
    const solo = state('g-solo', {
      hasChoice: false,
      choiceCount: 0,
      isAllOf: true,
      parts: [
        { ...OAK, satisfied: true },
        { ...SINEW, satisfied: false },
      ],
    });
    const target = await mountRail({ choices: [BAND_CHOICE], states: [solo, state('g-grip')] });

    assert.deepEqual(
      tilesIn(target).map((tile) => [tile.dataset.slotKind, tile.dataset.slotState]),
      [
        ['fixed', 'met'],
        ['fixed', 'short'],
      ]
    );
  });

  it('drops the always-used heading while a row above the bands is itself a choice', async () => {
    const mixed = {
      ...BAND_CHOICE,
      band: false,
      groupId: 'g-mixed',
      options: [option(0, [OAK], true), option(1, [STRIP], true)],
    };
    const target = await mountRail({
      choices: [BAND_CHOICE, mixed],
      states: [state('g-mixed', { choiceCount: 2 }), state('g-grip')],
    });

    assert.ok(target.querySelector('[data-requirement-band="g-grip"]'));
    assert.ok(!target.textContent.includes(localized(`${BAND}.Fixed`)));
  });

  it('draws a read-only rail band as a locked record', async () => {
    const target = await mountRail({ readOnly: true });
    assert.ok(target.querySelector('[data-requirement-band="g-grip"][role="group"]'));
    assert.equal(target.querySelectorAll('[data-choice-band-frame][role="img"]').length, 3);
  });
});
