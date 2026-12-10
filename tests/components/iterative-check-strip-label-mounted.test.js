/**
 * The Crafting Action editor's Check strip: its label and its place above the difficulty.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createActionEditorHarness } from '../helpers/iterativeActionEditorHarness.js';
import { craftingAction as action } from '../helpers/iterativeAttemptFixtures.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import { disposeManagerSuite } from './manager-mounted-shared.js';

const LIBRARY = Object.freeze({
  version: 2,
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [action('strike', 'Strike', { check: 'roll' })],
});
const HIT = {
  type: 'fixed',
  rollFormula: '1d20',
  fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true, start: 10 }],
};

const IT = 'FABRICATE.Admin.Manager.Iterative';
const say = (key) => game.i18n.localize(key);
const NAMED = '<b>Smithing</b> check';

const editor = createActionEditorHarness(
  { library: LIBRARY, routed: HIT, recipes: [] },
  { text: say }
);
const { $ } = editor;
const openEditor = (id, options = {}) => editor.open(id, options);

describe('the Crafting Action editor Check strip', () => {
  let restoreI18n;
  before(async () => {
    await editor.load();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(() => editor.close());

  after(() => {
    restoreI18n();
    disposeManagerSuite();
  });

  it('labels the strip with the Check Name, else Crafting check, and draws it above the difficulty', async () => {
    const kicker = () => {
      const facts = $('[data-iterative-check-facts]');
      return facts.ownerDocument.querySelector(`[id="${facts.getAttribute('aria-labelledby')}"]`)
        .textContent;
    };
    await openEditor('strike');
    assert.equal(kicker().trim(), rendered(`${IT}.CheckStripLabel`), 'an unnamed check');
    await editor.close();
    await openEditor('strike', {
      routed: {
        type: 'relative',
        name: NAMED,
        rollFormula: '1d20',
        dc: 12,
        relativeOutcomes: [
          { id: 'failure', name: 'Failure', dc: -100, success: false },
          { id: 'success', name: 'Success', dc: 0, success: true },
          { id: 'great', name: 'Great success', dc: 10, success: true },
        ],
        fixedOutcomes: [],
      },
    });
    assert.ok(
      $('[data-iterative-check-fact="outcomes"]').textContent.includes(
        rendered(`${IT}.CheckFactTiers`, { count: 3 })
      ),
      'three tiers read as a count of three'
    );
    assert.equal(kicker().trim(), NAMED);
    const order = [
      '[data-iterative-check-note]',
      '[data-iterative-check-facts]',
      '[data-iterative-difficulty-section]',
    ].map((selector) => $(selector));
    for (let i = 0; i < order.length - 1; i += 1)
      assert.ok(
        order[i].compareDocumentPosition(order[i + 1]) & 4,
        'callout, then strip, then difficulty'
      );
  });
});
