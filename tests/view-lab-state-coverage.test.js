/**
 * Every lab state map: each key is named by a case `query` on each screen that renders
 * it, or carries a reasoned waiver, so a missing row fails here rather than waiting on a hand audit.
 */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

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
import { LAB_START_INPUT_STATES } from './view-lab/world/labIterativeStartInputs.js';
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
  checkAdderNone: {
    [CHECKS]:
      'the state edits one recipe’s allowed actions; Checks › Crafting draws the checkTiered check unchanged',
    [ACTION]:
      'the state edits one recipe’s allowed actions; the Action editor draws the checkTiered library unchanged',
  },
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
        assert.ok(!covered.has(screen), `${key} on ${screen}: a case covers it, drop the waiver`);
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
  LAB_START_RULE_RECIPE_STATES, // the ingredient start-rule recipe states
  LAB_REQUIREMENT_STATES,
  LAB_REQUIREMENT_RECIPE_STATES,
  LAB_MATERIAL_STATES,
  LAB_START_INPUT_STATES, // spread into LAB_MATERIAL_STATES, and audited in its own name too
  LAB_PREVIEW_RECIPE_STATES,
  LAB_ITERATIVE_RECIPE_STATES, // the recipe rows, with the recipe maps above spread into it
});

/** `map -> state -> reason`: a state no case names, and why. Empty while every state has a case. */
const EXCLUDED_STATES = Object.freeze({});

/**
 * Each audited state that no case names and no exclusion excuses, each exclusion with a blank
 * reason, and each exclusion that is stale: its state is named, or is no state of its map.
 */
function unnamedStates(maps, exclusions, isNamed) {
  const missing = [];
  for (const [mapName, map] of Object.entries(maps)) {
    const excluded = exclusions[mapName] ?? {};
    for (const key of Object.keys(map)) {
      if (!Object.hasOwn(excluded, key)) {
        if (!isNamed(key)) missing.push(`${mapName}.${key}`);
      } else if (!String(excluded[key] ?? '').trim()) {
        missing.push(`${mapName}.${key}: the exclusion gives no reason`);
      } else if (isNamed(key)) {
        missing.push(`${mapName}.${key}: a case names it, drop the exclusion`);
      }
    }
    for (const key of Object.keys(excluded)) {
      if (!Object.hasOwn(map, key)) missing.push(`${mapName}.${key}: no such state`);
    }
  }
  for (const mapName of Object.keys(exclusions)) {
    if (!Object.hasOwn(maps, mapName)) missing.push(`${mapName}: no audited map`);
  }
  return missing;
}

test('every state of every audited map is named by a case, or excluded with a reason', () => {
  const isNamed = (key) => screensNaming(key).size > 0;
  assert.deepEqual(unnamedStates(STATE_MAPS, EXCLUDED_STATES, isNamed), []);
});

test('the guard reports an unnamed state, a blank reason and a stale exclusion', () => {
  const maps = { LAB_PROBE_STATES: { named: {}, unnamed: {}, excused: {}, blank: {}, stale: {} } };
  const exclusions = {
    LAB_PROBE_STATES: {
      excused: 'no screen draws it',
      blank: '  ',
      stale: 'a case names it',
      gone: 'no such state',
    },
    LAB_GONE_STATES: { any: 'no such map' },
  };
  const isNamed = (key) => key === 'named' || key === 'stale';
  assert.deepEqual(unnamedStates(maps, exclusions, isNamed), [
    'LAB_PROBE_STATES.unnamed',
    'LAB_PROBE_STATES.blank: the exclusion gives no reason',
    'LAB_PROBE_STATES.stale: a case names it, drop the exclusion',
    'LAB_PROBE_STATES.gone: no such state',
    'LAB_GONE_STATES: no audited map',
  ]);
});

/** The `LAB_*_STATES` exports no audit above names, each with why it is not an E3-E8 surface. */
const EXCLUDED_MAPS = Object.freeze({
  LAB_ITERATIVE_STATES:
    'E1/E2 counters, actions and validation fixtures; its E3-E8 members are spread from the maps audited above',
  LAB_CHECK_PREVIEW_STATES:
    'the rolled-readout preview of non-iterative checks, not an iterative surface',
  LAB_HISTORY_DATA_STATES:
    'run-history data for the journal history views, not an iterative surface',
  LAB_GATHERING_FACT_STATES:
    "finished gathering records for the journal's run facts, not an iterative surface",
  LAB_GATHERING_AWARD_STATES:
    'finished gathering runs owing a pick, for the journal award face, not an iterative surface',
});

test('every lab state map is audited above or excluded with a reason', async () => {
  const worldDir = join(import.meta.dirname, 'view-lab/world');
  const found = new Set();
  const files = readdirSync(worldDir).filter((name) => name.endsWith('.js'));
  for (const file of files) {
    const exports = await import(pathToFileURL(join(worldDir, file)).href);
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
