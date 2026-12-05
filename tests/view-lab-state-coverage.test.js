/**
 * Every lab state map (issue 3096): each key is named by a case `query` on each screen that renders
 * it, or carries a reasoned waiver, so a missing row fails here rather than waiting on a hand audit.
 */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { VIEW_LAB_CASES } from '../scripts/lib/viewLabCases.js';

import { LAB_ITERATIVE_RECIPE_STATES } from './view-lab/world/labIterative.js';
import { LAB_CHECK_STATES } from './view-lab/world/labIterativeCheck.js';
import {
  LAB_CIRCUMSTANCE_RECIPE_STATES,
  LAB_CIRCUMSTANCE_STATES,
} from './view-lab/world/labIterativeCircumstances.js';
import { LAB_MATERIAL_STATES } from './view-lab/world/labIterativeMaterials.js';
import {
  LAB_MODIFIER_STATES,
  LAB_START_RULE_RECIPE_STATES,
} from './view-lab/world/labIterativeModifiers.js';
import { LAB_PREVIEW_RECIPE_STATES } from './view-lab/world/labIterativePreview.js';
import {
  LAB_REQUIREMENT_RECIPE_STATES,
  LAB_REQUIREMENT_STATES,
} from './view-lab/world/labIterativeRequirements.js';
import { LAB_SESSIONS_STATES, LAB_SUPPLY_STATES } from './view-lab/world/labIterativeSupply.js';
import { LAB_STATUS_STATES } from './view-lab/world/labWorkpieceStatuses.js';

const namesState = (viewCase, key) =>
  viewCase.query?.iterative === key || viewCase.query?.iterativeRecipes === key;
const screensNaming = (key) =>
  new Set(
    VIEW_LAB_CASES.filter((viewCase) => namesState(viewCase, key)).map(
      (viewCase) => viewCase.expectView ?? ''
    )
  );

const CHECKS = 'checks-crafting';
const EDITOR = 'recipe-edit';
const ACTION = 'iterative-action-edit';
/** The screens that render the iterative check's states; each state names the ones it must be on. */
const CHECK_SCREENS = Object.freeze([CHECKS, EDITOR, ACTION]);

/** `state -> screen -> reason`: the screens a check state has no surface on. */
const CHECK_WAIVERS = Object.freeze({
  checkNoTiers: {
    [ACTION]:
      'the pick lists Default and Custom with the difficulty-tier entries absent; no element is unique to the state',
  },
  checkOffNoLanding: {
    [EDITOR]:
      'the Landing Outcome is chosen on Checks › Crafting only; the editor hides the card as checkOff does',
    [ACTION]:
      'the Landing Outcome is chosen on Checks › Crafting only; the card shows the checkOff note',
  },
  checkPerActionTiers: {
    [CHECKS]:
      'a count check sharing the Checks › Crafting surface checkCount covers; its per-action tiers show only in the recipe Preview (-choose-own-tier)',
    [ACTION]:
      'its custom successes picks draw the same Custom field checkCount covers here; the per-action tiers show only in the recipe Preview',
  },
  checkPassFail: {
    [CHECKS]:
      'the Checks › Crafting tier table draws two rows the checkTiered frame already shows; only the Action editor strip reads Pass or fail',
    [EDITOR]: 'the recipe editor draws its routed tiers with no element unique to a two-tier check',
  },
  checkNamed: {
    [EDITOR]:
      'the recipe editor names no routed check; the Check Name reads on the Action editor and Checks',
  },
  checkUnknownTier: {
    [CHECKS]:
      'nothing on the route renders it; covered by managerIterativeSessionsAndChecks.js iterativeUnknownDifficultyTier (manager-iterative-difficulty-unknown)',
    [EDITOR]: 'the unknown tier is on a library action, and the editor lists only recipe overrides',
  },
});

test('every check state is named on each screen that renders it, or waived with a reason', () => {
  const missing = [];
  for (const key of Object.keys(LAB_CHECK_STATES)) {
    const covered = screensNaming(key);
    const waived = CHECK_WAIVERS[key] ?? {};
    for (const screen of CHECK_SCREENS) {
      const reason = waived[screen];
      if (reason) {
        assert.ok(reason.length > 20, `${key} on ${screen}: the waiver gives its reason`);
        assert.ok(
          !covered.has(screen),
          `${key} on ${screen}: a case now covers it, drop the waiver`
        );
      } else if (!covered.has(screen)) {
        missing.push(`${key} on ${screen}`);
      }
    }
  }
  assert.deepEqual(missing, [], 'register a case for each, or waive it with its reason');
  for (const [key, screens] of Object.entries(CHECK_WAIVERS)) {
    assert.ok(Object.hasOwn(LAB_CHECK_STATES, key), `${key} is a check state`);
    for (const screen of Object.keys(screens)) {
      assert.ok(CHECK_SCREENS.includes(screen), `${key}: ${screen} is a check screen`);
    }
  }
});

test('each check state has its own expectSelector on Checks › Crafting', () => {
  const seen = new Map();
  const checkCases = VIEW_LAB_CASES.filter(
    (entry) =>
      entry.expectView === CHECKS && Object.hasOwn(LAB_CHECK_STATES, entry.query?.iterative)
  );
  for (const viewCase of checkCases) {
    const key = viewCase.query.iterative;
    const owner = seen.get(viewCase.expectSelector);
    assert.ok(
      owner === undefined || owner === key,
      `${viewCase.id}: its selector is already asserted by ${owner}`
    );
    seen.set(viewCase.expectSelector, key);
  }
});

/** Maps whose every state a case must name; none of their states is deferred to a later packet. */
const STATE_MAPS = Object.freeze({
  LAB_SUPPLY_STATES, // Post-goal Rest and the supply states
  LAB_SESSIONS_STATES,
  LAB_CIRCUMSTANCE_STATES,
  LAB_CIRCUMSTANCE_RECIPE_STATES,
  LAB_STATUS_STATES,
  LAB_MODIFIER_STATES,
  LAB_START_RULE_RECIPE_STATES, // the ingredient start-rule recipe states (#3088)
  LAB_REQUIREMENT_STATES,
  LAB_REQUIREMENT_RECIPE_STATES,
  LAB_MATERIAL_STATES,
  LAB_PREVIEW_RECIPE_STATES,
  LAB_ITERATIVE_RECIPE_STATES, // the recipe rows, with the recipe maps above spread into it
});

/** `map -> state -> reason`, each naming the packet it waits for. Empty while every state has a case. */
const DEFERRED = Object.freeze({});

test('every Rest, circumstance, status and other lab state is named by a case, or deferred to a packet', () => {
  const missing = [];
  for (const [mapName, map] of Object.entries(STATE_MAPS)) {
    const deferred = DEFERRED[mapName] ?? {};
    for (const key of Object.keys(map)) {
      if (deferred[key]) {
        assert.match(deferred[key], /\bP[89]\b/, `${mapName}.${key}: the waiver names its packet`);
        assert.equal(screensNaming(key).size, 0, `${mapName}.${key}: now covered, drop the waiver`);
      } else if (screensNaming(key).size === 0) {
        missing.push(`${mapName}.${key}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

/** The `LAB_*_STATES` exports no audit above names, each with why it is not an E3-E8 surface. */
const EXCLUDED_MAPS = Object.freeze({
  LAB_ITERATIVE_STATES:
    'E1/E2 counters, actions and validation fixtures; its E3-E8 members are spread from the maps audited above',
  LAB_CHECK_PREVIEW_STATES:
    'the rolled-readout preview of non-iterative checks, not an iterative surface',
  LAB_HISTORY_DATA_STATES:
    'run-history data for the journal history views, not an iterative surface',
});

test('every lab state map is audited above or excluded with a reason', async () => {
  const worldDir = join(import.meta.dirname, 'view-lab/world');
  const found = new Set();
  const files = readdirSync(worldDir).filter((name) => name.endsWith('.js'));
  for (const file of files) {
    const exports = await import(join(worldDir, file));
    for (const name of Object.keys(exports)) if (/^LAB_\w*STATES$/.test(name)) found.add(name);
  }
  const audited = new Set(['LAB_CHECK_STATES', ...Object.keys(STATE_MAPS)]);
  for (const name of found) {
    assert.ok(
      audited.has(name) || EXCLUDED_MAPS[name]?.length > 20,
      `${name}: audit it, or exclude it with a reason`
    );
  }
  for (const name of Object.keys(EXCLUDED_MAPS)) {
    assert.ok(found.has(name), `${name}: no such map, drop the exclusion`);
    assert.ok(!audited.has(name), `${name}: audited, drop the exclusion`);
  }
});
