/**
 * The Journal tab's top-bar readouts, mounted: one sessions chip per iterative crafting system that
 * counts the character's sessions, then the world clock, over the lab's `supply*` states.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  WORKPIECE_NOW,
  installWorkpieceEnv,
  supplyListing,
} from '../helpers/iterativeJournalListing.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const TOP_BAR = 'src/ui/svelte/apps/journal/JournalTopBarChips.svelte';
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-journal-top-bar-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/presenters/worldTimeLabel.js',
    // The sessions chips' presenter and the Session Supply read it closes over.
    'src/ui/presenters/iterative/iterativeSupply.js',
    'src/systems/iterative/sessionSupply.js',
    'src/systems/iterative/iterativeRefusals.js',
    'src/systems/iterative/actionCategory.js',
    'src/systems/normalize/checkEvaluation.js',
    'src/systems/normalize/everySessionEffects.js',
    'src/systems/normalize/iterativeAdjustments.js',
    'src/systems/normalize/iterativeCheck.js',
    'src/systems/normalize/iterativeCircumstances.js',
    'src/systems/normalize/iterativeCounterRule.js',
    'src/systems/normalize/iterativeLibrary.js',
    'src/systems/normalize/iterativeRecord.js',
    'src/systems/normalize/iterativeSessionSupply.js',
    'src/systems/normalize/iterativeStartRules.js',
    'src/systems/normalize/workpieceStatuses.js',
    'src/config/flags.js',
    'src/utils/scalars.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/ChipFrame.svelte',
    'src/ui/svelte/components/WorldClockChip.svelte',
    TOP_BAR,
  ],
  componentPath: TOP_BAR,
  rootClass: 'fabricate-app',
});

const HOUR = 3600;
const SUPPLY = 'FABRICATE.App.Journal.Iterative.Supply.';
const CALENDAR = () => ({ day: 13, hour: 8, minute: 0, secondsPerDay: 86_400 });

/** The character's supplies the Journal listing carries over the lab's `iterative` state. */
function suppliesOf(iterative, options = {}) {
  installWorkpieceEnv();
  return supplyListing('iterative-list', iterative, options).listing.sessionSupplies;
}

/** The services the top bar reads: the journal's world time and listing, and the calendar. */
const services = (sessionSupplies, { worldTime = WORKPIECE_NOW, calendar = CALENDAR } = {}) => ({
  journal: { worldTime, listing: { selectedActorId: 'Actor.actor-1', sessionSupplies } },
  getWorldTimeComponents: calendar,
});

async function mount(supplies, options = {}) {
  const target = await harness.mount({ services: services(supplies, options) });
  flushSync();
  return target;
}

const chips = (target) => [...target.querySelectorAll('[data-iterative-supply]')];
const text = (node) => node.textContent.replaceAll(/\s+/gu, ' ').trim();

before(() => harness.setup());
afterEach(() => harness.remount());
after(() => harness.teardown());

describe('the Journal top bar', () => {
  const STATES = {
    supply: {
      tone: 'info',
      bank: '5',
      next: true,
      text: String.raw`${SUPPLY}CountBanked:{"n":3,"bankLimit":5} ${SUPPLY}NextIn:{"span":"${SUPPLY}HourMany:{\"n\":6}"}`,
    },
    supplyUncapped: {
      tone: 'info',
      bank: null,
      next: true,
      text: String.raw`${SUPPLY}CountMany:{"n":3} ${SUPPLY}NextIn:{"span":"${SUPPLY}HourMany:{\"n\":6}"}`,
    },
    supplyEmpty: { tone: 'warning', bank: null, next: false, text: `${SUPPLY}CountMany:{"n":0}` },
    supplyFull: {
      tone: 'info',
      bank: '5',
      next: false,
      text: `${SUPPLY}CountBanked:{"n":5,"bankLimit":5}`,
    },
    supplyInvalid: { tone: 'warning', bank: null, next: false, text: `${SUPPLY}Unreadable` },
  };
  for (const [state, expected] of Object.entries(STATES)) {
    it(`draws the sessions chip of ${state} with its count as a status, then the clock`, async () => {
      const target = await mount(suppliesOf(state));
      const bar = target.querySelector('.fabricate-app-journal-clock');
      const [sessions, clock] = bar.children;
      assert.ok(clock.matches('[data-world-clock]'), 'the clock is rightmost');
      assert.match(text(clock), /WorldClock\.Label/u);
      assert.equal(chips(target).length, 1, 'one chip for the one system');
      assert.ok(sessions.matches('[data-iterative-supply="lab-ironworks"]:not([role])'));
      const status = sessions.querySelector(':scope > .visually-hidden[role="status"]');
      const announced = status.textContent.trim();
      assert.ok(announced.length > 0, 'the count is announced');
      assert.ok(sessions.querySelector('.manager-chip.is-clock').textContent.includes(announced));
      assert.ok(!/Next/u.test(announced), 'and its Next in reading is not');
      assert.deepEqual(
        [
          sessions.dataset.iterativeSupplyTone,
          sessions.getAttribute('data-iterative-supply-bank'),
          sessions.hasAttribute('data-iterative-supply-next'),
          sessions.hasAttribute('data-iterative-supply-named'),
        ],
        [expected.tone, expected.bank, expected.next, false]
      );
      const chip = sessions.querySelector('.manager-chip.is-clock');
      assert.ok(chip.classList.contains(`is-${expected.tone}`), chip.className);
      assert.equal(
        chip.querySelector('.fab-world-clock-line').classList.contains('is-warning'),
        expected.tone === 'warning',
        'the glyph, label and value take the warning ink'
      );
      assert.ok(chip.querySelector('i.fa-hourglass-half'), 'the hourglass glyph');
      assert.equal(text(chip), expected.text);
      assert.equal(
        Boolean(chip.querySelector('.fab-world-clock-value')),
        expected.next,
        'a value span only for a next session'
      );
    });
  }

  it('names each chip when two systems show, each with its own policy', async () => {
    const shown = chips(await mount(suppliesOf('supplyTwoSystems')));
    assert.deepEqual(
      shown.map((chip) => chip.dataset.iterativeSupply),
      ['lab-ironworks', 'lab-glassworks']
    );
    assert.ok(shown.every((chip) => chip.hasAttribute('data-iterative-supply-named')));
    assert.match(text(shown[0]), /Supply\.Named:\{"system":"Ironworks","title":".*CountBanked/u);
    assert.match(text(shown[1]), /"system":"Glassworks".*CountOne.*HourMany:\{\\"n\\":18\}/u);
  });

  it('recomputes the chip at a world-time tick with no actor write', async () => {
    const supplies = suppliesOf('supply');
    const written = JSON.stringify(supplies);
    const target = await mount(supplies);
    assert.match(text(chips(target)[0]), /CountBanked:\{"n":3,/u);
    const later = { worldTime: WORKPIECE_NOW + 6 * HOUR };
    await harness.setProps({ services: services(supplies, later) });
    flushSync();
    assert.match(text(chips(target)[0]), /CountBanked:\{"n":4,.*HourMany:\{\\"n\\":8\}/u);
    assert.equal(JSON.stringify(supplies), written, 'nothing was written');
  });

  it('draws the chip when the character has no active workpiece', async () => {
    installWorkpieceEnv();
    const { listing } = supplyListing('iterative-list', 'supply', {
      edit: (active) => {
        active.length = 0;
      },
    });
    assert.equal(listing.activeRuns.length, 0, 'NON-VACUITY: no active workpiece');
    const [chip] = chips(await mount(listing.sessionSupplies));
    assert.match(text(chip), /CountBanked:\{"n":3,"bankLimit":5\}.*HourMany/u);
  });

  it('draws only the clock with no iterative system, or one with unlimited sessions', async () => {
    const unlimited = suppliesOf('supplyUnlimited');
    assert.ok(unlimited.length > 0, 'NON-VACUITY: the unlimited system is read');
    for (const supplies of [[], undefined, unlimited]) {
      harness.remount();
      const target = await mount(supplies);
      assert.ok(target.querySelector('[data-world-clock]'), 'the clock still shows');
      assert.equal(chips(target).length, 0, 'no sessions chip');
    }
  });

  it('keeps the sessions chip when no calendar can name the day, and draws nothing with neither', async () => {
    const noCalendar = { calendar: () => null };
    const target = await mount(suppliesOf('supply'), noCalendar);
    assert.equal(chips(target).length, 1);
    const row = target.querySelector('.fabricate-app-journal-clock');
    assert.equal(row.querySelectorAll(':scope > [data-world-clock]').length, 0, 'no world clock');
    harness.remount();
    const empty = await mount([], noCalendar);
    assert.ok(!empty.querySelector('.fabricate-app-journal-clock'), 'no empty row');
  });
});
