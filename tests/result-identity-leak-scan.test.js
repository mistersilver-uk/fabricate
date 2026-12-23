/**
 * The hidden-result leak scan: the player's whole Crafting detail, Journal and Inventory models,
 * and the complication chat line, carry none of a hidden component's identity before the
 * character makes it, carry it after, and always carry it for a GM. Each seam is scanned on its
 * own subtree, so a seam that drops the veil fails the first scan and one that ignores the reader
 * fails the second and third.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { complicationChatEntries } from '../src/systems/craftChatEntries.js';
import { InventoryListingBuilder } from '../src/ui/presenters/InventoryListingBuilder.js';
import { itemDetailsKey } from '../src/ui/presenters/itemDetailsKeys.js';
import {
  resultIdentityReader,
  VEILED_GLYPH,
  veiledOutputRow,
} from '../src/ui/presenters/resultIdentity.js';
import { resultOutputRows } from '../src/ui/presenters/resultOutputRows.js';

import {
  assertMasked,
  assertShown,
  character,
  craftingDetail,
  GM,
  hiddenResult,
  journalListing,
  localize,
  OUTPUTS,
  PLAYER,
  recipe,
  SECRET,
  system,
} from './helpers/leakScanWorld.js';
import { localized } from './helpers/localizedCopy.js';

// --- Crafting detail --------------------------------------------------------------------------

const craftingSeams = (detail) => ({
  outputs: detail.result?.items,
  steps: detail.steps,
  stages: detail.progressiveStages,
  itemDetails: detail.itemDetails,
});

describe('leak scan: Crafting detail', () => {
  for (const mode of ['simple', 'progressive']) {
    it(`${mode}: masks every seam before discovery, names it after and for a GM`, () => {
      const seams = (options) => craftingSeams(craftingDetail({ mode, ...options }));
      assertMasked(craftingDetail({ mode }), `${mode} detail`);
      const made = seams({ actor: character({ 'recipe-1': [SECRET.id] }) });
      const gm = seams({ viewer: GM });
      const seam = mode === 'progressive' ? 'stages' : 'outputs';
      assertShown(made[seam], `${mode} ${seam} after discovery`);
      assertShown(gm[seam], `${mode} ${seam} for a GM`);
      assertShown(made.itemDetails, `${mode} item details after discovery`);
      assertShown(gm.itemDetails, `${mode} item details for a GM`);
    });
  }

  it('a discovery under another recipe or by another character still masks', () => {
    assertMasked(craftingDetail({ actor: character({ 'recipe-2': [SECRET.id] }) }), 'other recipe');
    assertMasked(craftingDetail({ actor: character({}, 'actor-2') }), 'other character');
  });

  it('a veiled row is its stand-in, its glyph and its amount, and opens its veiled details', () => {
    const detail = craftingDetail({});
    const key = itemDetailsKey({ kind: 'result', id: 'res-hidden' });
    assert.deepEqual(detail.result.items[0], {
      name: 'Mystery',
      img: null,
      glyph: VEILED_GLYPH,
      qty: 1,
      veiled: true,
      detailsKey: key,
    });
    assert.deepEqual(detail.itemDetails[key], {
      kind: 'result',
      veiled: true,
      discovered: false,
      name: 'Mystery',
      img: null,
      tags: [],
      owned: null,
      description: { mode: 'none', paragraphs: [] },
      hint: '',
      resultId: 'res-hidden',
    });
  });

  it('a discovered result opens its full details, with the sheet the GM allowed', () => {
    const detail = craftingDetail({ actor: character({ 'recipe-1': [SECRET.id] }) });
    const entry = detail.itemDetails[itemDetailsKey({ kind: 'result', id: 'res-hidden' })];
    assert.equal(entry.veiled, false);
    assert.equal(entry.discovered, true);
    assert.deepEqual(entry.tags, SECRET.tags);
    assert.equal(entry.owned, 0);
    assert.deepEqual(entry.description, { mode: 'own', paragraphs: ['SentinelAuthored'] });
    assert.equal(entry.sheetUuid, SECRET.registeredItemUuid);
  });

  it('a redacted recipe that shows its results masks them and carries no item details', () => {
    const access = {
      reason: 'teaser',
      visible: true,
      teaserState: { isTeaser: true, hiddenFields: ['ingredients', 'description'] },
    };
    const detail = craftingDetail({ access });
    assert.deepEqual(detail.redaction.hiddenFields, ['ingredients', 'description']);
    assert.equal(detail.result.items[0].name, 'Mystery');
    assert.equal(detail.result.items[0].veiled, true);
    assertMasked(detail, 'teaser');
    assert.equal(Object.hasOwn(detail, 'itemDetails'), false);
    const made = craftingDetail({ access, actor: character({ 'recipe-1': [SECRET.id] }) });
    assertShown(made.result.items, 'a teaser read by a character who made it');
    assert.equal(Object.hasOwn(made, 'itemDetails'), false);
  });

  it('a mode that reads no disclosures carries no item details', () => {
    assert.equal(Object.hasOwn(craftingDetail({ mode: 'alchemy' }) ?? {}, 'itemDetails'), false);
  });
});

// --- Journal ----------------------------------------------------------------------------------

const journalSeams = (listing) => {
  const run = listing.activeRuns.find((entry) => entry.id === 'run-1');
  const owed = listing.activeRuns.find((entry) => entry.id === 'run-2');
  return { yields: run?.steps.map((step) => step.craftingYield), picks: owed?.awardChoices };
};

describe('leak scan: Journal', () => {
  for (const mode of ['simple', 'progressive']) {
    it(`${mode}: masks yields and owed picks before discovery, names them after and for a GM`, () => {
      assertMasked(journalListing({ mode }), `${mode} journal`);
      const made = journalSeams(
        journalListing({ mode, actor: character({ 'recipe-1': [SECRET.id] }) })
      );
      const gm = journalSeams(journalListing({ mode, viewer: GM }));
      for (const seam of ['yields', 'picks']) {
        assertShown(made[seam], `${mode} ${seam} after discovery`);
        assertShown(gm[seam], `${mode} ${seam} for a GM`);
      }
    });
  }

  it('reads hidden from the run terms, so a GM showing the live result leaves the pick masked', () => {
    const { yields, picks } = journalSeams(journalListing({}));
    assertMasked({ yields, picks }, 'run-owned surfaces');
    assert.equal(picks[0].alternatives[0].name, 'Mystery');
  });
});

// --- Inventory --------------------------------------------------------------------------------

function producedBy({ viewer = PLAYER, actor = character() } = {}) {
  const sys = { ...system('simple'), enableEssences: false };
  const target = {
    id: 'recipe-1',
    name: 'Forge',
    craftingSystemId: 'sys-1',
    ingredientSets: [],
    results: [hiddenResult()],
  };
  const builder = new InventoryListingBuilder({
    recipeManager: { getRecipes: () => [target], toolMatchesItem: () => false },
    craftingSystemManager: { getSystems: () => [sys] },
    localize,
    nowWorldTime: () => 0,
  });
  const listing = builder.buildListing({ craftingActor: actor, viewer });
  return listing.rows.find((row) => row.componentId === SECRET.id)?.producedBy ?? null;
}

describe('leak scan: Inventory', () => {
  it('a recipe whose result is veiled is not listed as producing it', () => {
    assert.deepEqual(producedBy(), []);
    const made = producedBy({ actor: character({ 'recipe-1': [SECRET.id] }) });
    assert.deepEqual(
      made.map((entry) => entry.recipeId),
      ['recipe-1']
    );
    assert.deepEqual(
      producedBy({ viewer: GM }).map((entry) => entry.recipeId),
      ['recipe-1']
    );
  });
});

// --- Chat and readers -------------------------------------------------------------------------

describe('leak scan: complication chat and the reader', () => {
  const fired = (buckets) => [
    {
      resultId: 'res-hidden',
      componentId: SECRET.id,
      complicationId: 'cx',
      buckets,
      complication: { id: 'cx', name: 'Crack', visibility: 'visible' },
    },
  ];

  it('a stage whose hidden result was not awarded is named by its stand-in', () => {
    const sys = system('progressive');
    const forge = recipe(OUTPUTS);
    assertMasked(complicationChatEntries(fired(['halted']), sys, forge), 'chat');
    assert.equal(
      complicationChatEntries(fired(['halted']), sys, forge)[0].componentName,
      'Mystery'
    );
    assertShown(complicationChatEntries(fired(['full']), sys, forge), 'an awarded stage');
  });

  it('rows read with no reader mask every hidden result', () => {
    const rows = resultOutputRows(OUTPUTS, { system: system('simple'), localize });
    assertMasked(rows, 'no reader');
    assert.deepEqual(rows[0], veiledOutputRow(hiddenResult(), localize));
  });

  it('the stand-in falls back to the hidden-item label', () => {
    const bare = hiddenResult('res-bare', { hidden: true });
    assert.equal(veiledOutputRow(bare, localized).name, localized('FABRICATE.Labels.HiddenItem'));
  });

  it('a GM reader and a mode that reads no disclosures never veil', () => {
    const result = hiddenResult();
    assert.equal(
      resultIdentityReader({ isGM: true }).forRecipe('recipe-1', 'simple')(result),
      false
    );
    assert.equal(
      resultIdentityReader({ actor: character() }).forRecipe('recipe-1', 'alchemy')(result),
      false
    );
    assert.equal(
      resultIdentityReader({ actor: character() }).forRecipe('recipe-1', 'simple')(result),
      true
    );
  });
});
