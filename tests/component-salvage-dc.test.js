import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { salvageDisplayDc } from '../src/ui/presenters/salvageCheckNeed.js';
import { componentSalvageDc } from '../src/ui/svelte/apps/manager/component/componentSalvageDc.js';

const check = (extra) => ({ rollFormula: '1d20', ...extra });
const system = (mode, config) => ({
  salvageResolutionMode: mode,
  salvageCraftingCheck: { [mode]: config },
});

/** Each shape with the DC the player is shown for it (`salvageDisplayDc`, as the listing builder calls it). */
const SHAPES = [
  ['simple, authored DC', system('simple', check({ dc: 12 })), {}, 12],
  ['simple, no DC authored', system('simple', check({})), {}, 15],
  [
    'simple, component override',
    system('simple', check({ dc: 12 })),
    { salvage: { dcOverride: 9 } },
    9,
  ],
  ['simple, check off', system('simple', { rollFormula: '' }), {}, null],
  ['simple, count check', system('simple', check({ evaluation: { product: 'count' } })), {}, null],
  ['simple, roll under', system('simple', check({ evaluation: { direction: 'under' } })), {}, null],
  ['routed relative', system('routed', check({ type: 'relative', dc: 14 })), {}, 14],
  [
    'routed relative, override',
    system('routed', check({ type: 'relative', dc: 14 })),
    { salvage: { dcOverride: 16 } },
    16,
  ],
  ['routed fixed range', system('routed', check({ type: 'fixed', dc: 14 })), {}, null],
  ['progressive', system('progressive', check({ dc: 14 })), { difficulty: 5 }, null],
];

describe('the DC the inspector’s salvage note states', () => {
  for (const [name, sys, component, expected] of SHAPES) {
    it(`is what the player is shown: ${name}`, () => {
      assert.equal(componentSalvageDc(sys, component), expected);
    });
  }

  it('agrees with salvageDisplayDc wherever the check is on', () => {
    for (const [, sys, component] of SHAPES) {
      const mode = sys.salvageResolutionMode;
      const config = sys.salvageCraftingCheck[mode];
      if (config.rollFormula === '') continue;
      const routedType =
        mode === 'routed' ? (config.type === 'fixed' ? 'fixed' : 'relative') : null;
      assert.equal(
        componentSalvageDc(sys, component),
        salvageDisplayDc({ mode, routedType, config, component })
      );
    }
  });
});
