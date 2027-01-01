import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Window } from 'happy-dom';

import { bindBackNavigation, isTextControl } from '../../src/ui/svelte/util/backNavigationInput.js';

function mount() {
  const window = new Window();
  const { document } = window;
  const app = document.createElement('div');
  document.body.append(app);
  let backs = 0;
  const unbind = bindBackNavigation(app, () => {
    backs += 1;
  });
  const fire = (EventType, type, init) => {
    const event = new EventType(type, { bubbles: true, cancelable: true, ...init });
    app.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return {
    app,
    document,
    unbind,
    backs: () => backs,
    key: (init = {}) =>
      fire(window.KeyboardEvent, 'keydown', { key: 'ArrowLeft', altKey: true, ...init }),
    mouse: (type, button = 3) => fire(window.MouseEvent, type, { button }),
    add: (tag, attributes = {}) => {
      const node = document.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      app.append(node);
      return node;
    },
  };
}

describe('isTextControl', () => {
  const cases = [
    [{ tagName: 'INPUT', type: 'text' }, true],
    [{ tagName: 'INPUT', type: 'SEARCH' }, true],
    [{ tagName: 'INPUT', type: 'number' }, true],
    [{ tagName: 'INPUT', type: 'checkbox' }, false],
    [{ tagName: 'INPUT', type: 'radio' }, false],
    [{ tagName: 'INPUT', type: 'range' }, false],
    [{ tagName: 'INPUT', type: 'button' }, false],
    [{ tagName: 'TEXTAREA' }, true],
    [{ tagName: 'SELECT' }, true],
    [{ tagName: 'DIV', isContentEditable: true }, true],
    [{ tagName: 'DIV', isContentEditable: false }, false],
    [{ tagName: 'BUTTON' }, false],
    [null, false],
  ];
  for (const [node, expected] of cases) {
    it(`${node?.tagName ?? 'nothing'} ${node?.type ?? node?.isContentEditable ?? ''} is ${expected}`, () => {
      assert.equal(isTextControl(node), expected);
    });
  }
});

describe('bindBackNavigation', () => {
  it('goes back on Alt+Left and leaves Ctrl, Meta and Shift presses alone', () => {
    const lab = mount();
    assert.equal(lab.key(), true);
    assert.equal(lab.backs(), 1);
    for (const modifier of ['ctrlKey', 'metaKey', 'shiftKey']) {
      assert.equal(lab.key({ [modifier]: true }), false, modifier);
    }
    assert.equal(lab.backs(), 1);
  });

  it('counts an open dialog element as a modal, and a dialog without aria-modal as none', () => {
    const lab = mount();
    const plain = lab.add('div', { role: 'dialog' });
    assert.equal(lab.key(), true);
    assert.equal(lab.backs(), 1, 'a dialog that is not modal does not block');
    plain.remove();
    lab.add('dialog', { open: '' });
    assert.equal(lab.key(), true);
    assert.equal(lab.mouse('pointerup'), true);
    assert.equal(lab.backs(), 1, 'an open dialog element consumes both and goes nowhere');
  });

  it('removes every listener on unbind', () => {
    const lab = mount();
    lab.unbind();
    assert.equal(lab.key(), false);
    for (const type of ['mousedown', 'pointerup', 'mouseup', 'auxclick'])
      assert.equal(lab.mouse(type), false);
    assert.equal(lab.backs(), 0);
  });
});
