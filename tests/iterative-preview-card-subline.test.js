/**
 * The Preview action card's sub-line (costs, then whether it rolls and at what DC) and its keyed
 * effect line, which names the one counter that varies and appends what every outcome shares.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { startDryRunStep } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import {
  action,
  card,
  effect,
  library,
  oneStep,
  preview,
  system,
} from './helpers/iterativePreviewWorld.js';

installFoundryUtilsEnv();

const readyOf = (lib, options = {}) => {
  const { dryRun, startModel } = preview(oneStep(), {
    sys: system(lib, options.routed),
    ...options,
  });
  return startModel(startDryRunStep(dryRun));
};
const only = (...effects) => {
  const lib = library();
  lib.actions = [action('only', { check: 'roll', effects })];
  return lib;
};

describe('the sub-line', () => {
  it('names the costs paid and the difficulty the action rolls', () => {
    const lib = library();
    lib.actions = [
      action('paid', {
        check: 'roll',
        costs: [{ id: 'burn', counterId: 'fuel', amount: '3' }],
      }),
    ];
    assert.equal(card(readyOf(lib), 'paid').note, 'Costs Fuel 3 · Rolls DC 0');
  });

  it('falls back to the check’s name where the plan reads no difficulty', () => {
    const routed = { ...ROUTED_CHECK, name: 'Smithing check' };
    const lib = only();
    const world = preview(oneStep(), { sys: system(lib, routed), unusable: ['only'] });
    const ready = world.startModel(startDryRunStep(world.dryRun));
    assert.equal(card(ready, 'only').note, 'No cost · Rolls the Smithing check');
  });
});

describe('the keyed effect line', () => {
  const success = { combine: 'all', success: true };

  it('appends what every outcome shares after the one counter that varies', () => {
    const lib = only(
      effect('grow', 'heat', '5', success),
      effect('wear', 'fuel', '1', { combine: 'all' }, 'subtract')
    );
    const { effect: line } = card(readyOf(lib), 'only');
    assert.match(line.line, /^Heat [+0−\d / ]+, Fuel −1$/, line.line);
  });

  it('names every outcome when two counters vary', () => {
    const lib = only(
      effect('grow', 'heat', '5', success),
      effect('wear', 'fuel', '1', { combine: 'all', success: false }, 'subtract')
    );
    assert.match(card(readyOf(lib), 'only').effect.line, / · /);
  });
});
