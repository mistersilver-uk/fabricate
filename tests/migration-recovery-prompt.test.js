/** Tests for the pure GM migration-abort recovery prompt builder. */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMigrationRecoveryPrompt,
  MIGRATION_RECOVERY_ACTIONS,
} from '../src/migration/migrationRecoveryPrompt.js';

import { localized } from './helpers/localizedCopy.js';

const PREFIX = 'FABRICATE.Migration.Recovery.';
/** The keyed localizer: every key renders as its token, so assertions compare keys and data. */
const keyed = (key, data) => localized(key, data);
/** The prompt body escapes HTML, so the expected copy is escaped the same way. */
const copy = (name, data) =>
  localized(PREFIX + name, data)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const ABORT_CONTEXT = {
  downgradeTo: '1.2.0',
  label: 'Rename gathering Region concept to Realm',
  documents: [
    {
      type: 'recipe',
      id: 'recipe-42',
      name: 'Potion of Healing',
      error: 'macroOutcome provider has no return keys',
      fix: 'Update the recipe macro to return component keys',
      macroHint: 'return { components: {...} }',
    },
    {
      type: 'craftingSystem',
      id: 'system-7',
      error: 'invalid required field',
      fix: 'Delete the system or restore its name',
    },
  ],
};

test('default / pre-selected button is "Keep existing data" (spec § GM prompt defaults)', () => {
  const config = buildMigrationRecoveryPrompt(ABORT_CONTEXT, keyed);

  assert.equal(config.default, MIGRATION_RECOVERY_ACTIONS.KEEP);

  const defaultButtons = config.buttons.filter((button) => button.default === true);
  assert.equal(defaultButtons.length, 1, 'exactly one default button');
  assert.equal(defaultButtons[0].action, MIGRATION_RECOVERY_ACTIONS.KEEP);
  assert.equal(defaultButtons[0].label, localized(`${PREFIX}KeepButton`, undefined));

  // The default button is ordered first.
  assert.equal(config.buttons[0].action, MIGRATION_RECOVERY_ACTIONS.KEEP);
});

test('config exposes both choices: keep and fix/retry', () => {
  const config = buildMigrationRecoveryPrompt(ABORT_CONTEXT, keyed);

  const byName = (a, b) => a.localeCompare(b);
  const actions = config.buttons.map((button) => button.action);
  assert.deepEqual(
    [...actions].sort(byName),
    [MIGRATION_RECOVERY_ACTIONS.FIX_AND_RETRY, MIGRATION_RECOVERY_ACTIONS.KEEP].sort(byName)
  );

  const fixButton = config.buttons.find(
    (button) => button.action === MIGRATION_RECOVERY_ACTIONS.FIX_AND_RETRY
  );
  assert.equal(fixButton.default, false, 'fix/retry is not the default');
  assert.equal(fixButton.label, localized(`${PREFIX}FixAndRetryButton`, undefined));
});

test('content surfaces downgradeTo and the aborted migration label', () => {
  const config = buildMigrationRecoveryPrompt(ABORT_CONTEXT, keyed);

  assert.ok(config.content.includes(copy('Downgrade', { version: '1.2.0' })), 'downgrade target');
  assert.ok(config.content.includes(copy('AbortedDuring', { label: ABORT_CONTEXT.label })));
  assert.ok(
    config.content.includes(copy('Intro', undefined)),
    'the assurance is scoped to the aborted pass'
  );
});

test('content surfaces per-document remediation from the abort context', () => {
  const config = buildMigrationRecoveryPrompt(ABORT_CONTEXT, keyed);
  const [recipe, system] = ABORT_CONTEXT.documents;

  assert.ok(config.content.includes(copy('DocumentsHeader', { count: 2 })));
  assert.ok(
    config.content.includes(
      copy('DocumentLine', {
        type: recipe.type,
        identity: recipe.id,
        name: ` (${recipe.name})`,
        error: recipe.error,
      })
    ),
    'type, id, name and exact error present'
  );
  assert.ok(config.content.includes(copy('DocumentFix', { fix: recipe.fix })));
  assert.ok(config.content.includes(copy('DocumentMacroHint', { macroHint: recipe.macroHint })));
  assert.ok(
    config.content.includes(
      copy('DocumentLine', {
        type: system.type,
        identity: system.id,
        name: '',
        error: system.error,
      })
    ),
    'second document present'
  );
  assert.ok(config.content.includes(copy('DocumentFix', { fix: system.fix })));
});

test('content documents the explicit, reload-driven retry (no same-pass auto-retry)', () => {
  const config = buildMigrationRecoveryPrompt(ABORT_CONTEXT, keyed);

  assert.ok(
    config.content.includes(copy('RetryHint', undefined)),
    'explains the reload-driven re-run'
  );
});

test('uses an injected localizer when provided', () => {
  const localize = (key) => {
    if (key === 'FABRICATE.Migration.Recovery.KeepButton') return 'KEEP_LOCALIZED';
    if (key === 'FABRICATE.Migration.Recovery.Title') return 'TITLE_LOCALIZED';
    // Echo the key for everything else to exercise the key-echo fallback path in
    // the builder's localizer wrapper (an unresolved key returns the fallback).
    return key;
  };
  const config = buildMigrationRecoveryPrompt(ABORT_CONTEXT, localize);

  assert.equal(config.title, 'TITLE_LOCALIZED');
  const keepButton = config.buttons.find(
    (button) => button.action === MIGRATION_RECOVERY_ACTIONS.KEEP
  );
  assert.equal(keepButton.label, 'KEEP_LOCALIZED');
  // Keys that echo back fall through to the fallback copy, never the raw key.
  assert.ok(config.content.startsWith('<p>'));
  assert.ok(!config.content.includes(PREFIX));
  // The fallback paragraphs mirror the builder: intro, downgrade and retry hint always; the
  // "aborted during" line only with a label; the documents header only with failed documents.
  const expectedParagraphs =
    3 + Number(Boolean(ABORT_CONTEXT.label)) + Number(ABORT_CONTEXT.documents.length > 0);
  assert.equal((config.content.match(/<p>/g) ?? []).length, expectedParagraphs);
});

test('falls back to "unknown" when downgradeTo is missing', () => {
  const config = buildMigrationRecoveryPrompt(
    { documents: [], label: 'X', downgradeTo: null },
    keyed
  );
  assert.ok(
    config.content.includes(
      copy('Downgrade', { version: localized(`${PREFIX}UnknownVersion`, undefined) })
    )
  );
});

test('escapes HTML in document fields', () => {
  const config = buildMigrationRecoveryPrompt({
    downgradeTo: '1.0.0',
    label: 'L',
    documents: [{ type: 'recipe', id: '<b>x</b>', error: 'a & b', fix: '"quote"' }],
  });
  assert.match(config.content, /&lt;b&gt;x&lt;\/b&gt;/, 'angle brackets escaped');
  assert.match(config.content, /a &amp; b/, 'ampersand escaped');
  assert.match(config.content, /&quot;quote&quot;/, 'double quotes escaped');
});

test('omits the documents list when no failures are provided', () => {
  const config = buildMigrationRecoveryPrompt(
    { downgradeTo: '1.0.0', label: 'L', documents: [] },
    keyed
  );
  assert.doesNotMatch(config.content, /<ul/, 'no documents list rendered');
  // Still includes the keep/retry guidance and downgrade recommendation.
  assert.ok(config.content.includes(copy('RetryHint', undefined)));
});
