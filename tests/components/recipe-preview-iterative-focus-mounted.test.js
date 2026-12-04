/** Where focus lands in the mounted Preview after each transition and each press. */
import assert from 'node:assert/strict';
import { afterEach, before, describe, it } from 'node:test';

import { managerModule } from './manager-mounted-shared.js';
import {
  cardOf,
  hook,
  installPreviewSuite,
  openButton,
  press,
  running,
  settle,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

describe('where focus lands after each Preview transition', () => {
  let movePreviewFocus;
  let root;

  before(async () => {
    ({ movePreviewFocus } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewFocus.js'
    ));
  });
  afterEach(() => root?.remove());

  /** A Preview root holding `html`, in the document so its nodes can take focus. */
  function drawn(html) {
    root = document.createElement('div');
    root.innerHTML = html;
    document.body.appendChild(root);
    return root;
  }
  const at = (selector) => root.querySelector(selector);

  const READY_CARD =
    '<div data-iterative-action="a" data-iterative-card-state="ready"><button id="card"></button></div>';
  const KICKER = '<span data-iterative-preview-actions tabindex="-1" id="kicker"></span>';

  it('moves Start to the first enabled card, else the Actions kicker', () => {
    drawn(
      `${KICKER}<div data-iterative-action="b" data-iterative-card-state="disabled"><button id="off" disabled></button></div>${READY_CARD}`
    );
    assert.ok(movePreviewFocus(root, 'start') === at('#card'));
    assert.ok(document.activeElement === at('#card'));
    drawn(
      `${KICKER}<div data-iterative-action="a" data-iterative-card-state="busy"><button id="card"></button></div>`
    );
    assert.ok(movePreviewFocus(root, 'start') === at('#kicker'), 'a busy card is not ready');
    drawn(
      `${KICKER}<div data-iterative-action="a" data-iterative-card-state="ready"><button id="card" disabled></button></div>`
    );
    assert.ok(movePreviewFocus(root, 'start') === at('#kicker'), 'a disabled button is skipped');
    assert.ok(document.activeElement === at('#kicker'));
  });

  it('moves a step-ending press to Next, else the End notice', () => {
    drawn(
      '<button data-iterative-preview-next id="next"></button><div data-iterative-preview-end tabindex="-1" id="end"></div>'
    );
    assert.ok(movePreviewFocus(root, 'ended') === at('#next'));
    drawn(
      '<button data-iterative-preview-next id="next" disabled></button><div data-iterative-preview-end tabindex="-1" id="end"></div>'
    );
    assert.ok(movePreviewFocus(root, 'ended') === at('#end'), 'a disabled Next is skipped');
    drawn('<div data-iterative-preview-end tabindex="-1" id="end"></div>');
    assert.ok(movePreviewFocus(root, 'ended') === at('#end'));
    assert.ok(document.activeElement === at('#end'));
  });

  it('moves Next, Restart and a refused Start to Start, and a character change to the picker', () => {
    drawn(
      '<button data-iterative-preview-start id="start"></button><button data-iterative-preview-restart id="restart"></button><button data-iterative-preview-character id="character"></button>'
    );
    for (const transition of ['next', 'restart', 'refused']) {
      assert.ok(movePreviewFocus(root, transition) === at('#start'), transition);
      assert.ok(document.activeElement === at('#start'), transition);
    }
    assert.ok(movePreviewFocus(root, 'actor') === at('#character'));
    assert.ok(document.activeElement === at('#character'));
  });

  it('moves nothing when no target is present or enabled, or the transition is unknown', () => {
    drawn('<button data-iterative-preview-start id="start" disabled></button>');
    const before = document.activeElement;
    for (const transition of ['next', 'restart', 'refused', 'start', 'ended', 'actor', 'dropped']) {
      assert.equal(movePreviewFocus(root, transition), false, transition);
    }
    assert.equal(movePreviewFocus(null, 'next'), false, 'with no root');
    assert.ok(document.activeElement === before, 'focus stayed where it was');
  });
});

describe('focus after a press that stays on the running face', () => {
  /** A held Longsword Hammer press: its `rollCheck` waits on the returned `release`. */
  async function held() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const controller = await running('iw-r-longsword', { rollCheck });
    const button = openButton('hammer');
    button.focus();
    button.click();
    await settle();
    return { controller, button, release: (value) => release(value) };
  }
  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('moves focus to the first enabled card when the press disabled the pressed one', async () => {
    await running('iw-r-longsword');
    await press('stoke');
    await press('stoke');
    assert.equal(cardOf('planish').getAttribute('data-iterative-card-state'), 'ready');
    await press('planish', 'success');
    assert.equal(hook('phase'), 'running');
    assert.equal(cardOf('planish').getAttribute('data-iterative-card-state'), 'disabled');
    assert.ok(document.activeElement === openButton('hammer'), 'focus left the disabled card');
  });

  it('restores focus to the first enabled card when a landed reply finds it lost', async () => {
    const { button, release } = await held();
    button.blur();
    assert.ok(document.activeElement === document.body, 'focus is nowhere');
    release(HIT);
    await settle();
    assert.ok(document.activeElement === openButton('hammer'), 'focus came back to a card');
  });

  it('leaves focus on a control outside the Preview when a reply lands', async () => {
    const { release } = await held();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    release(HIT);
    await settle();
    const stayed = document.activeElement === outside;
    outside.remove();
    assert.ok(stayed, 'a landed reply never takes focus from a control the GM moved to');
  });
});
