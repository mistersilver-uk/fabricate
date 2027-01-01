import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Window } from 'happy-dom';

import { captureScrollers, restoreScrollers } from '../../src/ui/svelte/util/scrollSnapshot.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const FAST = { windowMs: 2000, intervalMs: 5 };

function panelWith(...classes) {
  const { document } = new Window();
  const panel = document.createElement('div');
  for (const className of classes) {
    const child = document.createElement('div');
    child.className = className;
    panel.append(child);
  }
  return { document, panel };
}

describe('scrollSnapshot', () => {
  it('always records the root, and only the descendants that are scrolled', () => {
    const { panel } = panelWith('a', 'b', 'c');
    panel.children[1].scrollTop = 30;
    panel.children[2].scrollLeft = 8;
    const found = captureScrollers(panel);
    assert.deepEqual(
      found.map(({ path, top, left }) => [path.join('.'), top, left]),
      [
        ['', 0, 0],
        ['1', 30, 0],
        ['2', 0, 8],
      ]
    );
  });

  it('restores a matching element, vertical and horizontal', async () => {
    const { panel } = panelWith('a', 'b');
    panel.children[1].scrollTop = 30;
    panel.children[1].scrollLeft = 8;
    const saved = captureScrollers(panel);
    panel.children[1].scrollTop = 0;
    panel.children[1].scrollLeft = 0;
    await restoreScrollers(panel, saved, new AbortController().signal, FAST);
    assert.equal(panel.children[1].scrollTop, 30);
    assert.equal(panel.children[1].scrollLeft, 8);
  });

  it('never scrolls an element that does not match, and gives up at the deadline', async () => {
    const { panel } = panelWith('a', 'b');
    panel.children[1].scrollTop = 30;
    const saved = captureScrollers(panel);
    panel.children[1].className = 'other';
    panel.children[1].scrollTop = 0;
    const started = Date.now();
    await restoreScrollers(panel, saved, new AbortController().signal, {
      windowMs: 60,
      intervalMs: 5,
    });
    assert.equal(panel.children[1].scrollTop, 0);
    assert.equal(Date.now() - started < 1000, true, 'it stopped at the deadline');
  });

  it('takes an element that appears or matches late', async () => {
    const { document, panel } = panelWith('a', 'b');
    panel.children[1].scrollTop = 30;
    const saved = captureScrollers(panel);
    panel.children[1].remove();
    const pending = restoreScrollers(panel, saved, new AbortController().signal, FAST);
    await wait(25);
    const late = document.createElement('div');
    late.className = 'b';
    panel.append(late);
    await pending;
    assert.equal(late.scrollTop, 30);
    assert.equal(panel.children[0].scrollTop, 0);
  });

  it('stops at once when aborted', async () => {
    const { panel } = panelWith('a');
    panel.children[0].scrollTop = 30;
    const saved = captureScrollers(panel);
    panel.children[0].scrollTop = 0;
    const controller = new AbortController();
    controller.abort();
    await restoreScrollers(panel, saved, controller.signal, FAST);
    assert.equal(panel.children[0].scrollTop, 0);
  });
});
