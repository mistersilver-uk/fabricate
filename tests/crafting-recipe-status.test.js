import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  craftingRecipeStatus,
  craftingRowStatus,
  CRAFTING_RECIPE_STATUS_PRESENTATION,
} from '../src/ui/svelte/util/craftingRecipeStatus.js';
import { CRAFTING_BROWSE_STATUS } from '../src/ui/presenters/CraftingListingBuilder.js';

const EXPECTED = {
  [CRAFTING_BROWSE_STATUS.AVAILABLE]: {
    tone: 'success',
    labelKey: 'FABRICATE.App.Crafting.Status.Available',
  },
  [CRAFTING_BROWSE_STATUS.LOCKED]: {
    tone: 'neutral',
    labelKey: 'FABRICATE.App.Crafting.Status.Locked',
  },
  [CRAFTING_BROWSE_STATUS.UNKNOWN]: {
    tone: 'info',
    labelKey: 'FABRICATE.App.Crafting.Status.Unknown',
  },
  [CRAFTING_BROWSE_STATUS.EXHAUSTED]: {
    tone: 'warning',
    labelKey: 'FABRICATE.App.Crafting.Status.Exhausted',
  },
  [CRAFTING_BROWSE_STATUS.MISSING_MATERIALS]: {
    tone: 'danger',
    labelKey: 'FABRICATE.App.Crafting.Status.MissingMaterials',
  },
  [CRAFTING_BROWSE_STATUS.DISCOVERY]: {
    tone: 'info',
    labelKey: 'FABRICATE.App.Crafting.Status.Discovery',
  },
  [CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE]: {
    tone: 'danger',
    labelKey: 'FABRICATE.App.Crafting.Status.CheckUnrollable',
  },
  [CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET]: {
    tone: 'warning',
    labelKey: 'FABRICATE.App.Crafting.Status.RequirementsUnmet',
  },
};

describe('craftingRecipeStatus', () => {
  for (const [status, expected] of Object.entries(EXPECTED)) {
    it(`maps ${status} to its tone/icon/labelKey`, () => {
      const descriptor = craftingRecipeStatus(status);
      assert.equal(descriptor.tone, expected.tone);
      assert.equal(descriptor.labelKey, expected.labelKey);
      assert.equal(typeof descriptor.icon, 'string');
      assert.ok(descriptor.icon.length > 0, 'icon is a non-empty class string');
    });
  }

  it('falls back to the neutral "unknown" descriptor for an unrecognized status', () => {
    const descriptor = craftingRecipeStatus('not-a-real-status');
    assert.equal(descriptor.labelKey, 'FABRICATE.App.Crafting.Status.Unknown');
  });

  it('reads a check that cannot roll as uncraftable, as missing materials does', () => {
    const tone = (status) => craftingRecipeStatus(status).tone;
    assert.equal(tone(CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE), 'danger');
    assert.equal(
      tone(CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE),
      tone(CRAFTING_BROWSE_STATUS.MISSING_MATERIALS)
    );
  });

  it('returns frozen descriptors (presentation is immutable)', () => {
    const descriptor = craftingRecipeStatus(CRAFTING_BROWSE_STATUS.AVAILABLE);
    assert.ok(Object.isFrozen(descriptor));
  });

  it('drift guard: every presentation key is a real CRAFTING_BROWSE_STATUS value', () => {
    const validStatuses = new Set(Object.values(CRAFTING_BROWSE_STATUS));
    for (const status of Object.keys(CRAFTING_RECIPE_STATUS_PRESENTATION)) {
      assert.ok(
        validStatuses.has(status),
        `presentation key "${status}" is not a CRAFTING_BROWSE_STATUS value`
      );
    }
  });

  it('drift guard: every CRAFTING_BROWSE_STATUS value has a presentation entry', () => {
    for (const status of Object.values(CRAFTING_BROWSE_STATUS)) {
      assert.ok(
        CRAFTING_RECIPE_STATUS_PRESENTATION[status],
        `status "${status}" has no presentation entry`
      );
    }
  });
});

describe('craftingRowStatus', () => {
  const MISSING = { browseStatus: CRAFTING_BROWSE_STATUS.MISSING_MATERIALS };
  const row = (recipe) => {
    const { kind, tone, icon } = craftingRowStatus(recipe);
    return [kind, tone, icon.split(' ').at(-1)];
  };

  it('tones and glyphs each kind of shortfall', () => {
    const cases = [
      [
        { browseStatus: CRAFTING_BROWSE_STATUS.AVAILABLE },
        ['craftable', 'success', 'fa-circle-check'],
      ],
      [{ ...MISSING, requirementGap: { kind: 'tool' } }, ['tool', 'danger', 'fa-wrench']],
      [{ ...MISSING, requirementGap: { kind: 'tools' } }, ['tool', 'danger', 'fa-wrench']],
      [
        { ...MISSING, requirementGap: { kind: 'component', almost: true } },
        ['near', 'warning', 'fa-puzzle-piece'],
      ],
      [{ ...MISSING, requirementGap: { kind: 'components' } }, ['short', 'neutral', 'fa-cube']],
      [{ ...MISSING, requirementGap: { kind: 'essence' } }, ['short', 'neutral', 'fa-cube']],
      [MISSING, ['short', 'neutral', 'fa-cube']],
    ];
    for (const [recipe, expected] of cases) assert.deepEqual(row(recipe), expected);
  });

  it('gives in progress and redacted rows their own kind, and the redacted one wins', () => {
    assert.equal(craftingRowStatus({ ...MISSING, inProgress: true }).kind, 'in-progress');
    const refused = { browseStatus: CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE, inProgress: true };
    assert.equal(craftingRowStatus(refused).kind, 'in-progress', 'over a check that refuses');
    const redacted = {
      ...MISSING,
      inProgress: true,
      requirementGap: { kind: 'tool' },
      redaction: { redacted: true },
    };
    assert.deepEqual(row(redacted), ['redacted', 'info', 'fa-circle-question']);
  });

  it('keeps the presentation of every other status', () => {
    const refused = { browseStatus: CRAFTING_BROWSE_STATUS.CHECK_UNROLLABLE };
    assert.equal(craftingRowStatus(refused).tone, 'danger');
    assert.equal(craftingRowStatus({ browseStatus: 'nonsense' }).tone, 'info');
  });
});
