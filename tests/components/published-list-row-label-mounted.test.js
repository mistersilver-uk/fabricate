/**
 * The published `ListRow`'s `ariaLabel`: an optional `data` key naming the open button, which must
 * contain the row's visible `name` (M22); a blank or non-string one is dropped, so the button keeps
 * the name its content gives it; and it names nothing on a row with no open button.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, mountEntry } = publishedEntrySeam('fabricate-published-list-row-label-');
const REFUSAL = 'Fabricate | published components: ';
const ROW = Object.freeze({ name: 'Smithy board', onOpen() {} });

describe('the published ListRow ariaLabel', () => {
  it('describes it as an optional data key', () => {
    assert.deepEqual(ui().describe('ListRow').props.ariaLabel, { kind: 'data', required: false });
  });

  it('names the open button, and an update that drops it gives the content’s name back', async () => {
    const { target, handle } = mountEntry('ListRow', {
      ...ROW,
      ariaLabel: 'Open the Smithy board',
    });
    await settle();
    const button = () => target.querySelector('button');
    assert.equal(button().getAttribute('aria-label'), 'Open the Smithy board');
    handle.update({ ...ROW });
    await settle();
    assert.equal(button().hasAttribute('aria-label'), false);
  });

  for (const ariaLabel of ['', ' '.repeat(3), 3]) {
    it(`drops ${JSON.stringify(ariaLabel)}, so the button keeps its content’s name`, async () => {
      const { target } = mountEntry('ListRow', { ...ROW, ariaLabel });
      await settle();
      assert.equal(target.querySelector('button').hasAttribute('aria-label'), false);
    });
  }

  it('refuses a label that does not keep the visible name (M22)', () => {
    assert.throws(
      () => mountEntry('ListRow', { ...ROW, ariaLabel: 'Open the board' }),
      (error) =>
        error.message.startsWith(REFUSAL) &&
        error.message.includes('"ariaLabel"') &&
        !error.message.includes('is not a data attribute')
    );
  });

  it('writes no name on a row with no open button', async () => {
    const { target } = mountEntry('ListRow', { name: 'Smithy board', ariaLabel: 'Smithy board' });
    await settle();
    assert.equal(target.querySelector('[aria-label]') === null, true);
  });
});
