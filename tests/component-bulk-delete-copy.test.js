/**
 * Pins the placeholder contract of the component bulk-remove strings the mounted `ComponentBulkEditPanel` suite cannot reach
 * without mounting the much heavier `CraftingSystemManagerRoot` (issue 1129; the set delete became
 * the reference's `Remove N components from {system}…` leg in the panel's dock for issue 1371
 * r16-list, maintainer ruling M23).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lang = JSON.parse(readFileSync(join(ROOT, 'lang/en.json'), 'utf8'));
const bulkEdit = lang.FABRICATE.Admin.Manager.Component.BulkEdit;
const deleteConfirm = lang.FABRICATE.Admin.Manager.Component.DeleteConfirm;

function assertTokens(template, tokens, label) {
  assert.equal(typeof template, 'string', `${label} exists`);
  for (const token of tokens) {
    assert.ok(template.includes(`{${token}}`), `${label} carries {${token}}`);
  }
}

describe('1129/copy component bulk-remove strings carry the placeholders the call sites fill', () => {
  it('the two-count strings carry their counts', () => {
    assertTokens(
      bulkEdit.RemoveArmedAnnouncement,
      ['count', 'recipes', 'system'],
      'RemoveArmedAnnouncement'
    );
    assertTokens(bulkEdit.Deleted, ['count', 'recipes'], 'Deleted');
    assertTokens(
      bulkEdit.DeletedWithDisabled,
      ['count', 'recipes', 'disabled'],
      'DeletedWithDisabled'
    );
  });

  it('the zero-disable case has its own shorter string, not a trailing "0 of them"', () => {
    assert.ok(!bulkEdit.Deleted.includes('{disabled}'), 'the short form names no disable count');
    assert.notEqual(bulkEdit.Deleted, bulkEdit.DeletedWithDisabled);
  });

  it('the plural recipe rows carry {count} and the singular rows do not', () => {
    assertTokens(bulkEdit.ImpactRecipes, ['count'], 'ImpactRecipes');
    assertTokens(bulkEdit.ImpactDisabled, ['count'], 'ImpactDisabled');
    for (const key of ['ImpactRecipesOne', 'ImpactDisabledOne']) {
      assert.equal(typeof bulkEdit[key], 'string', `${key} exists`);
      assert.ok(!bulkEdit[key].includes('{count}'), `${key} names no count token`);
    }
  });

  it('the remove labels name the system and branch on their count', () => {
    assertTokens(bulkEdit.RemoveOne, ['system'], 'RemoveOne');
    assertTokens(bulkEdit.Remove, ['count', 'system'], 'Remove');
    assertTokens(bulkEdit.RemoveNone, ['system'], 'RemoveNone');
    assertTokens(bulkEdit.RemoveArmed, ['count', 'system'], 'RemoveArmed');
    assertTokens(bulkEdit.RemoveNote, ['system'], 'RemoveNote');
    assert.equal(typeof bulkEdit.RemoveBlocked, 'string', 'RemoveBlocked exists');
    assert.notEqual(bulkEdit.RemoveArmed, bulkEdit.Remove);
  });
});

describe('1129/copy the singular delete dialog carries the same arithmetic', () => {
  // The bulk panel and the single-component dialog are fed by the SAME describer.
  it('carries the name, the rewrite count and the disable count', () => {
    assertTokens(deleteConfirm.Content, ['name', 'recipes', 'disabled'], 'Content');
  });
});
