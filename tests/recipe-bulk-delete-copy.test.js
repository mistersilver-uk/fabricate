/**
 * The recipe bulk-delete string contract (issue 1132) — structural checks only: placeholders the
 * call sites fill, and accessible names that contain their visible labels. The twin of
 * `essence-bulk-delete-copy.test.js` / `component-bulk-delete-copy.test.js`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lang = JSON.parse(readFileSync(join(ROOT, 'lang/en.json'), 'utf8'));
const bulkEdit = lang.FABRICATE.Admin.Manager.Recipe.BulkEdit;
const deleteConfirm = lang.FABRICATE.Admin.Manager.Recipe.DeleteConfirm;

// Mirrors the `format()` helper every call site uses: one `.replace()` per token.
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

describe('1132/copy the recipe delete strings carry the placeholders the call sites fill', () => {
  it('the count-bearing rows carry {count}', () => {
    assertTokens(bulkEdit.ImpactRecipes, ['count'], 'ImpactRecipes');
    assertTokens(bulkEdit.ImpactItems, ['count'], 'ImpactItems');
    assertTokens(bulkEdit.ImpactLearners, ['count'], 'ImpactLearners');
    assertTokens(bulkEdit.Deleted, ['count'], 'Deleted');
  });

  it('the singular rows are count-free and exist', () => {
    for (const key of ['ImpactRecipesOne', 'ImpactItemsOne', 'ImpactLearnersOne']) {
      assert.equal(typeof bulkEdit[key], 'string', `${key} exists`);
      assert.ok(!bulkEdit[key].includes('{count}'), `${key} names no count token`);
    }
  });

  it('the multi-count strings carry every count they are filled with', () => {
    assertTokens(bulkEdit.DeleteConfirmAria, ['count', 'items', 'learners'], 'DeleteConfirmAria');
    assertTokens(bulkEdit.DeletedWithItems, ['count', 'items'], 'DeletedWithItems');
    assertTokens(bulkEdit.DeletedWithLearners, ['count', 'learners'], 'DeletedWithLearners');
    assertTokens(
      bulkEdit.DeletedWithItemsAndLearners,
      ['count', 'items', 'learners'],
      'DeletedWithItemsAndLearners'
    );
    assertTokens(bulkEdit.DeleteArmedAnnouncement, ['count'], 'DeleteArmedAnnouncement');
  });

  it('the dialog branches carry the name and the counts each branch reports', () => {
    assertTokens(deleteConfirm.Title, ['name'], 'Title');
    assertTokens(deleteConfirm.Content, ['name', 'items', 'learners'], 'Content');
    assertTokens(deleteConfirm.ContentItems, ['name', 'items'], 'ContentItems');
    assertTokens(deleteConfirm.ContentLearners, ['name', 'learners'], 'ContentLearners');
    assertTokens(deleteConfirm.ContentPlain, ['name'], 'ContentPlain');
    assert.equal(typeof deleteConfirm.Confirm, 'string', 'the dialog has its own confirm label');
  });

  it('the numberless branch names no count', () => {
    const plain = interpolate(deleteConfirm.ContentPlain, { name: 'Sunfire Draught' });
    assert.equal(/\d/.test(plain.replace('Sunfire Draught', '')), false);
  });

  it('every {token} is consumed by a single interpolation pass', () => {
    const data = { count: 3, items: 2, learners: 4, name: 'X' };
    for (const template of [
      bulkEdit.DeleteConfirmAria,
      bulkEdit.DeletedWithItemsAndLearners,
      deleteConfirm.Content,
    ]) {
      assert.equal(/\{\w+\}/.test(interpolate(template, data)), false);
    }
  });
});

describe('1132/copy the recipe accessible names contain their visible labels', () => {
  // WCAG 2.5.3 Label in Name. A speech-input user activates a control by saying what they can READ,
  // so the accessible name has to CONTAIN the visible label string.
  it('the ARMED accessible name contains, and leads with, the armed label', () => {
    const name = interpolate(bulkEdit.DeleteConfirmAria, { count: 3, items: 2, learners: 4 });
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
      'the plural pair'
    );
    assert.ok(bulkEdit.DeleteAriaOne.includes(bulkEdit.DeleteOne), 'and the singular pair');
  });
});
