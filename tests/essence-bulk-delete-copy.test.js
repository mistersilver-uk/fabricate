/**
 * Pins the placeholder and label contract of the essence bulk-delete strings the mounted `EssenceBulkEditPanel` suite cannot
 * reach without mounting the much heavier `CraftingSystemManagerRoot` (issue 1036 — the copy defect
 * the driver found in the published `manager-essences- bulk-delete-armed` frame, plus the same
 * class of defect in the delete-summary toast).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { defineStructureContract } from './helpers/structureContract.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lang = JSON.parse(readFileSync(join(ROOT, 'lang/en.json'), 'utf8'));
const bulkEdit = lang.FABRICATE.Admin.Manager.Essence.BulkEdit;

// Mirrors the `format()` helper both call sites use: `text(key, fallback).replace(...)`
// for each token, one occurrence per token (the same algorithm `EssenceBulkEditPanel`'s
// own `format()` and `CraftingSystemManagerRoot`'s `essenceBulkDeletedMessage` use).
function interpolate(template, data) {
  let result = template;
  for (const [token, value] of Object.entries(data)) {
    result = result.replace(`{${token}}`, String(value));
  }
  return result;
}

function assertTokens(template, tokens, label) {
  assert.equal(typeof template, 'string', `${label} exists`);
  for (const token of tokens) {
    assert.ok(template.includes(`{${token}}`), `${label} carries {${token}}`);
  }
}

describe('1036/copy essence bulk-delete strings carry the placeholders the call sites fill', () => {
  it('the two-count strings carry both counts', () => {
    assertTokens(bulkEdit.DeleteConfirmAria, ['count', 'recipes'], 'DeleteConfirmAria');
    assertTokens(bulkEdit.Deleted, ['count', 'recipes'], 'Deleted');
    assertTokens(
      bulkEdit.DeletedWithDisabled,
      ['count', 'recipes', 'disabled'],
      'DeletedWithDisabled'
    );
    assertTokens(bulkEdit.DeleteArmedAnnouncement, ['count', 'recipes'], 'DeleteArmedAnnouncement');
  });

  it('the zero-disable case has its own shorter string, not a trailing "0 of them"', () => {
    assert.ok(!bulkEdit.Deleted.includes('{disabled}'), 'the short form names no disable count');
    assert.notEqual(bulkEdit.Deleted, bulkEdit.DeletedWithDisabled);
  });
});

// WCAG 2.5.3 Label in Name (issue 1132). A speech-input user activates a control by saying what
// they can READ, so the accessible name has to CONTAIN the visible label string.
describe('1132/copy essence bulk-delete names contain their visible labels', () => {
  it('the ARMED accessible name contains, and leads with, the armed label', () => {
    const name = interpolate(bulkEdit.DeleteConfirmAria, { count: 4, recipes: 2 });
    assert.ok(
      name.includes(bulkEdit.DeleteConfirm),
      `"${name}" must contain the visible label "${bulkEdit.DeleteConfirm}"`
    );
    assert.ok(name.startsWith(bulkEdit.DeleteConfirm), 'and lead with it, so it is said first');
  });

  it('the IDLE accessible name contains the idle visible label at both counts', () => {
    assert.ok(
      interpolate(bulkEdit.DeleteAria, { count: 3 }).includes(
        interpolate(bulkEdit.Delete, { count: 3 })
      ),
      'the plural pair — the half that shipped broken'
    );
    assert.ok(bulkEdit.DeleteAriaOne.includes(bulkEdit.DeleteOne), 'and the singular pair');
  });
});

describe('1156/copy the essence delete dialog carries its placeholders per branch', () => {
  const deleteConfirm = lang.FABRICATE.Admin.Manager.Essence.DeleteConfirm;

  it('each branch carries the name and the counts it reports', () => {
    assertTokens(deleteConfirm.Title, ['name'], 'Title');
    assertTokens(deleteConfirm.Content, ['name', 'components', 'recipes'], 'Content');
    assertTokens(deleteConfirm.ContentComponents, ['name', 'components'], 'ContentComponents');
    assertTokens(deleteConfirm.ContentRecipes, ['name', 'recipes'], 'ContentRecipes');
    assertTokens(deleteConfirm.ContentRecipesOne, ['name'], 'ContentRecipesOne');
    assertTokens(deleteConfirm.ContentOne, ['name', 'components'], 'ContentOne');
    assertTokens(deleteConfirm.ContentPlain, ['name'], 'ContentPlain');
  });

  it('the singular-recipe branches name no recipe count and the plain branch names no count', () => {
    assert.ok(!deleteConfirm.ContentRecipesOne.includes('{recipes}'));
    assert.ok(!deleteConfirm.ContentOne.includes('{recipes}'));
    const plain = interpolate(deleteConfirm.ContentPlain, { name: 'Fire' });
    assert.equal(/\d/.test(plain.replace('Fire', '')), false, 'and names no count');
  });
});

describe('the withheld-Colour note fallback matches the lang key (issue 1371 r20-store3)', () => {
  const note = bulkEdit.ColourWorldNote;

  // The panel's `text(key, fallback)` helper answers the fallback whenever `localize` echoes the
  // key, which is the state of every mounted harness — so a reworded key and a stale fallback
  // would ship two different sentences and the mounted assertion would read the wrong one.
  defineStructureContract(
    'is the SAME sentence the panel falls back to when the key is missing',
    'src/ui/svelte/apps/manager/essences/EssenceBulkEditPanel.svelte',
    {
      contains: [
        `text('FABRICATE.Admin.Manager.Essence.BulkEdit.ColourWorldNote', ${JSON.stringify(note)})`,
      ],
    }
  );
});
