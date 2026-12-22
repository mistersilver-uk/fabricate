/**
 * `IconButton`'s name tooltip, role set, rungs and glyph. Foundry's `TooltipManager`
 * shows `data-tooltip-text` on pointer hover by itself; keyboard focus is the component's job,
 * through the `APP_TOOLTIPS` facade its root hands it, so these tests mount it with
 * the bridge's facade, stub `game.tooltip` with the lab's call-recording manager and answer
 * `:focus-visible`.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  createLabTooltipManager,
  installFoundryShim,
} from '../view-lab/foundry/installFoundryShim.js';
import { createMinimalLabWorld } from '../view-lab/foundry/minimalLabWorld.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ICON_BUTTON = 'src/ui/svelte/components/IconButton.svelte';
const LOCALIZER = 'src/ui/svelte/util/appLocalizer.js';
const TOOLTIPS = 'src/ui/svelte/util/foundryTooltip.js';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-icon-button-tooltip-',
  rawModules: [LOCALIZER, TOOLTIPS],
  compiledModules: [ICON_BUTTON],
  componentPath: ICON_BUTTON,
});

/** The context a Fabricate root mounts its tree with: the bridge's facade under `APP_TOOLTIPS`. */
let rootContext;

before(async () => {
  await harness.setup();
  // The copies the compiled tree imports, so the key is the one the button reads.
  const { APP_TOOLTIPS } = await harness.loadRawModule(LOCALIZER);
  const { foundryTooltips } = await harness.loadRawModule(TOOLTIPS);
  rootContext = () => new Map([[APP_TOOLTIPS, foundryTooltips]]);
});
after(() => harness.teardown());
afterEach(() => {
  harness.remount();
  delete globalThis.game.tooltip;
});

/**
 * Mount one icon button under a root's context, or none with `context: null`, and hand back its
 * `<button>`, `:focus-visible` answered by `keyboard`.
 */
async function mountButton(props = {}, { keyboard = true, context = rootContext() } = {}) {
  const root = await harness.mount(
    { ariaLabel: 'Remove Iron ingot', icon: 'fas fa-xmark', ...props },
    { context: context ?? undefined }
  );
  const button = root.querySelector('button');
  assert.ok(Boolean(button), 'the icon button rendered no <button>');
  const matches = button.matches.bind(button);
  button.matches = (selector) => (selector === ':focus-visible' ? keyboard : matches(selector));
  return button;
}

function withTooltip() {
  const tooltip = createLabTooltipManager();
  globalThis.game.tooltip = tooltip;
  return tooltip;
}

const focus = (button) => button.dispatchEvent(new globalThis.FocusEvent('focus'));
const blur = (button) => button.dispatchEvent(new globalThis.FocusEvent('blur'));
const press = (button, key) =>
  button.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key, bubbles: true }));
const activations = (tooltip) => tooltip.calls.filter(([verb]) => verb === 'activate');

/** The recorded calls with each element named by `button`, never a DOM node to serialise. */
const transcript = (tooltip, button) =>
  tooltip.calls.map(([verb, element, options]) =>
    [verb, element === button ? 'button' : 'another', options].filter(Boolean)
  );

describe('IconButton writes its name as plain tooltip text', () => {
  it('writes the accessible name as `data-tooltip-text` and no `title`', async () => {
    const button = await mountButton();
    assert.equal(button.getAttribute('data-tooltip-text'), 'Remove Iron ingot');
    assert.ok(!button.hasAttribute('title'), 'an icon button must not carry a native title');
    assert.ok(!button.hasAttribute('data-tooltip'), 'the localized, HTML-cleaned path is unused');
  });

  it('writes `tooltip` in place of the name, and `tooltip=""` suppresses it', async () => {
    const hinted = await mountButton({ tooltip: 'Locked by the recipe' });
    assert.equal(hinted.getAttribute('data-tooltip-text'), 'Locked by the recipe');
    assert.equal(hinted.getAttribute('aria-label'), 'Remove Iron ingot');
    harness.remount();
    const silent = await mountButton({ tooltip: '' });
    assert.ok(!silent.hasAttribute('data-tooltip-text'), '`tooltip=""` must write no tooltip');
  });

  it('yields to a caller-written tooltip rather than stacking a second one', async () => {
    const overrides = ['title', 'data-tooltip', 'data-tooltip-html', 'data-tooltip-text'];
    for (const override of overrides) {
      const tooltip = withTooltip();
      const button = await mountButton({ [override]: 'Caller hint' });
      // A raw `data-tooltip-text` is the caller's own, so it stands; the name never does.
      const written = override === 'data-tooltip-text' ? 'Caller hint' : null;
      assert.equal(button.getAttribute('data-tooltip-text'), written, `${override} wins`);
      focus(button);
      assert.equal(activations(tooltip).length, 0, `${override} must suppress the focus tooltip`);
      harness.remount();
    }
  });
});

describe('IconButton shows its name under keyboard focus', () => {
  it('Tab activates the tooltip exactly once, with the name as plain text', async () => {
    const tooltip = withTooltip();
    const button = await mountButton({ ariaLabel: 'Rename <b>Iron</b>' });
    focus(button);
    assert.deepEqual(transcript(tooltip, button), [
      ['activate', 'button', { text: 'Rename <b>Iron</b>' }],
    ]);
    assert.equal(button.getAttribute('data-tooltip-text'), 'Rename <b>Iron</b>');
    assert.ok(!button.querySelector('b'), 'the name must stay text, never markup');
  });

  it('a pointer focus and click open no tooltip of their own', async () => {
    const tooltip = withTooltip();
    const button = await mountButton({}, { keyboard: false });
    focus(button);
    button.click();
    assert.equal(activations(tooltip).length, 0);
  });

  it('click, blur and Escape each close its own tooltip', async () => {
    for (const close of [(b) => b.click(), blur, (b) => press(b, 'Escape')]) {
      const tooltip = withTooltip();
      const button = await mountButton();
      focus(button);
      close(button);
      assert.ok(!tooltip.element, 'its own tooltip must close');
      assert.ok(!button.hasAttribute('aria-describedby'), 'Foundry drops the description');
      harness.remount();
    }
  });

  it('blur and Escape leave another element’s tooltip open', async () => {
    const tooltip = withTooltip();
    const button = await mountButton();
    const other = document.createElement('span');
    document.body.append(other);
    tooltip.activate(other, { text: 'Another hint' });
    blur(button);
    press(button, 'Escape');
    button.click();
    assert.ok(tooltip.element === other, 'only the button’s own tooltip may be dismissed');
    other.remove();
  });

  it('runs a caller’s focus, blur and keydown handlers first, then its own', async () => {
    const tooltip = withTooltip();
    const heard = [];
    const hear = (what) => {
      heard.push(what);
    };
    const { activate, deactivate } = tooltip;
    tooltip.activate = (...args) => {
      hear('activate');
      activate.apply(tooltip, args);
    };
    tooltip.deactivate = () => {
      hear('deactivate');
      deactivate.call(tooltip);
    };
    const button = await mountButton({
      onfocus: () => hear('focus'),
      onblur: () => hear('blur'),
      onkeydown: (event) => hear(`key ${event.key}`),
    });
    focus(button);
    press(button, 'Escape');
    focus(button);
    blur(button);
    assert.deepEqual(heard, [
      'focus',
      'activate',
      'key Escape',
      'deactivate',
      'focus',
      'activate',
      'blur',
      'deactivate',
    ]);
    assert.deepEqual(transcript(tooltip, button), [
      ['activate', 'button', { text: 'Remove Iron ingot' }],
      ['deactivate', 'button'],
      ['activate', 'button', { text: 'Remove Iron ingot' }],
      ['deactivate', 'button'],
    ]);
  });

  it('lets Escape reach an ancestor’s keydown listener, not prevented', async () => {
    withTooltip();
    const button = await mountButton();
    const heard = [];
    const listener = (event) => {
      heard.push([event.key, event.defaultPrevented]);
    };
    document.body.addEventListener('keydown', listener);
    try {
      focus(button);
      button.dispatchEvent(
        new globalThis.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
    } finally {
      document.body.removeEventListener('keydown', listener);
    }
    assert.deepEqual(heard, [['Escape', false]]);
  });

  it('reads `game.tooltip` when focus arrives, so a manager swapped in after mount is the one used', async () => {
    const button = await mountButton();
    const tooltip = withTooltip();
    focus(button);
    assert.deepEqual(transcript(tooltip, button), [
      ['activate', 'button', { text: 'Remove Iron ingot' }],
    ]);
  });

  it('does nothing outside Foundry, where there is no tooltip manager', async () => {
    const button = await mountButton();
    focus(button);
    press(button, 'Escape');
    blur(button);
    button.click();
  });

  it('does nothing when `game` is absent altogether, and still forwards the press', async () => {
    const pressed = [];
    const button = await mountButton({
      onclick: () => {
        pressed.push('click');
      },
    });
    const game = globalThis.game;
    delete globalThis.game;
    try {
      focus(button);
      press(button, 'Escape');
      blur(button);
      button.click();
    } finally {
      Object.assign(globalThis, { game });
    }
    assert.deepEqual(pressed, ['click']);
  });
});

describe('IconButton with no tooltip context, as a tree mounted without a Fabricate root', () => {
  it('still writes its hover text, and opens and closes no tooltip on focus, blur or a press', async () => {
    const tooltip = withTooltip();
    const pressed = [];
    const onclick = () => {
      pressed.push('click');
    };
    const button = await mountButton({ onclick }, { context: null });
    assert.equal(button.getAttribute('data-tooltip-text'), 'Remove Iron ingot');
    focus(button);
    press(button, 'Escape');
    blur(button);
    button.click();
    assert.deepEqual(transcript(tooltip, button), [], 'no call reached `game.tooltip`');
    assert.deepEqual(pressed, ['click']);
  });
});

describe('IconButton closes its own open tooltip when it goes away or changes under it', () => {
  it('closes it when unmounted', async () => {
    const tooltip = withTooltip();
    const button = await mountButton();
    focus(button);
    harness.remount();
    assert.deepEqual(transcript(tooltip, button), [
      ['activate', 'button', { text: 'Remove Iron ingot' }],
      ['deactivate', 'button'],
    ]);
  });

  it('closes it when an update changes the name it shows, or disables it', async () => {
    for (const next of [{ ariaLabel: 'Remove Ember salt' }, { disabled: true }]) {
      const tooltip = withTooltip();
      const button = await mountButton();
      focus(button);
      await harness.setProps(next);
      assert.ok(!tooltip.element, `${Object.keys(next)[0]}: its own tooltip must close`);
      harness.remount();
    }
  });

  it('keeps it open through an update that leaves its text and state alone', async () => {
    const tooltip = withTooltip();
    const button = await mountButton();
    focus(button);
    await harness.setProps({ 'aria-expanded': 'true' });
    assert.ok(tooltip.element === button, 'the tooltip stays on the button');
  });

  it('leaves another element’s tooltip open when it unmounts', async () => {
    const tooltip = withTooltip();
    const button = await mountButton();
    focus(button);
    const other = document.createElement('span');
    document.body.append(other);
    tooltip.activate(other, { text: 'Another hint' });
    harness.remount();
    assert.ok(tooltip.element === other, 'only the button’s own tooltip may be dismissed');
    other.remove();
  });
});

describe('IconButton maps its closed role set and rungs to the classes the sheet paints', () => {
  const classesOf = async (props) => [...(await mountButton(props)).classList];

  it('`neutral` adds nothing, and no role reaches the `<button>` as ARIA', async () => {
    const neutral = await mountButton({ role: 'neutral' });
    assert.deepEqual([...neutral.classList], ['fabricate-icon-button']);
    assert.ok(!neutral.hasAttribute('role'), 'the verb role is not an ARIA role');
  });

  it('maps each role, `ghost-danger` to both classes, and an unknown value to none', async () => {
    const expected = {
      primary: ['is-primary'],
      ghost: ['is-ghost'],
      danger: ['is-danger'],
      'ghost-danger': ['is-ghost', 'is-danger'],
      menuitem: [],
    };
    for (const [role, classes] of Object.entries(expected)) {
      assert.deepEqual(await classesOf({ role }), ['fabricate-icon-button', ...classes], role);
      harness.remount();
    }
  });

  it('orders the root, the rung, the role, then the caller’s extra class', async () => {
    assert.deepEqual(await classesOf({ size: '24', role: 'ghost', class: 'is-locked' }), [
      'fabricate-icon-button',
      'is-size-24',
      'is-ghost',
      'is-locked',
    ]);
    harness.remount();
    assert.deepEqual(await classesOf({ size: '26' }), ['fabricate-icon-button', 'is-size-26']);
    harness.remount();
    assert.deepEqual(await classesOf({ size: '30' }), ['fabricate-icon-button']);
  });

  it('draws `icon` as a hidden glyph', async () => {
    const glyph = (await mountButton({ icon: 'fas fa-link' })).querySelector('i');
    assert.equal(glyph?.className, 'fas fa-link');
    assert.equal(glyph?.getAttribute('aria-hidden'), 'true');
  });
});

describe('the View Lab shim records the tooltip a keyboard focus opens', () => {
  it('Tab to an icon button records one activation on the shim’s `game.tooltip`', async () => {
    const shim = installFoundryShim(createMinimalLabWorld({ i18n: globalThis.game.i18n }));
    try {
      const button = await mountButton({ ariaLabel: 'Link a world item' });
      focus(button);
      blur(button);
      assert.deepEqual(transcript(globalThis.game.tooltip, button), [
        ['activate', 'button', { text: 'Link a world item' }],
        ['deactivate', 'button'],
      ]);
    } finally {
      harness.remount();
      shim.restore();
    }
  });
});

describe('an icon button whose description repeats its tooltip', () => {
  const settled = () => new Promise((done) => setTimeout(done, 0));
  const describedIds = (button) => (button.getAttribute('aria-describedby') ?? '').split(' ');

  it('leaves the words to the open tooltip, then holds its own description again', async () => {
    withTooltip();
    const words = 'Players read the component’s description.';
    const button = await mountButton({ tooltip: words, description: words });
    const own = button.querySelector('span[hidden]').id;
    assert.deepEqual(describedIds(button), [own], 'at rest the description is read');
    focus(button);
    await settled();
    assert.deepEqual(describedIds(button), ['tooltip'], 'the open tooltip says it once');
    blur(button);
    await settled();
    assert.deepEqual(describedIds(button), [own], 'closed, the description is back');
  });

  it('keeps a description that says something else beside the open tooltip', async () => {
    withTooltip();
    const button = await mountButton({ tooltip: 'Hide it', description: 'Hidden until crafted' });
    const own = button.querySelector('span[hidden]').id;
    focus(button);
    await settled();
    assert.deepEqual(describedIds(button), ['tooltip', own]);
  });
});
