import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { createSvelteModuleCompiler } from '../helpers/compile-svelte-module.js';

const DURATION = 9000;

/** A clock that only moves when a test fires it. */
function fakeClock() {
  const pending = new Map();
  let next = 1;
  return {
    set: (run, ms) => {
      pending.set(next, { run, ms });
      return next++;
    },
    clear: (id) => pending.delete(id),
    fire: () => {
      for (const [id, { run }] of pending) {
        pending.delete(id);
        run();
      }
    },
    get pending() {
      return pending.size;
    },
    lastDelay: () => [...pending.values()].at(-1)?.ms,
  };
}

describe('the undo notice store', () => {
  let compiler;
  let createUndoNotice;
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-undo-notice-');
    ({ createUndoNotice } = await compiler.loadWithClosure(
      'src/ui/svelte/stores/undoNotice.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  const make = () => {
    const clock = fakeClock();
    return { clock, notice: createUndoNotice({ duration: DURATION, timers: clock }) };
  };

  it('shows one notice and a new one replaces it, restarting the wait', () => {
    const { clock, notice } = make();
    notice.show({ title: 'one' });
    notice.show({ title: 'two' });
    assert.equal(notice.current.title, 'two');
    assert.equal(clock.pending, 1, 'the first notice left no timer behind');
    assert.equal(clock.lastDelay(), DURATION);
  });

  it('marks each notice as its own, so a replacement is drawn and announced afresh', () => {
    const { notice } = make();
    notice.show({ title: 'one' });
    const first = notice.current.id;
    notice.show({ title: 'one' });
    assert.notEqual(notice.current.id, first);
  });

  it('goes when its wait is over', () => {
    const { clock, notice } = make();
    notice.show({ title: 'one' });
    assert.ok(notice.current);
    clock.fire();
    assert.equal(notice.current, null);
  });

  it('stays past its wait while the pointer or focus holds it, and goes once neither does', () => {
    const { clock, notice } = make();
    notice.show({ title: 'one' });
    notice.hold('pointer', true);
    notice.hold('focus', true);
    clock.fire();
    assert.ok(notice.current, 'held past the wait');
    notice.hold('pointer', false);
    assert.ok(notice.current, 'focus still holds it');
    notice.hold('focus', false);
    assert.equal(notice.current, null);
  });

  it('is not shortened by a release before its wait is over', () => {
    const { clock, notice } = make();
    notice.show({ title: 'one' });
    notice.hold('pointer', true);
    notice.hold('pointer', false);
    assert.ok(notice.current);
    clock.fire();
    assert.equal(notice.current, null);
  });

  it('does not carry a hold over to the next notice', () => {
    const { clock, notice } = make();
    notice.show({ title: 'one' });
    notice.hold('pointer', true);
    notice.show({ title: 'two' });
    clock.fire();
    assert.equal(notice.current, null);
  });

  it('can be dismissed, which stops its timer', () => {
    const { clock, notice } = make();
    notice.show({ title: 'one' });
    notice.dismiss();
    assert.equal(notice.current, null);
    assert.equal(clock.pending, 0);
  });

  it('clears when the state it describes moves on, and only then', () => {
    const { notice } = make();
    const token = {};
    notice.show({ title: 'one', token });
    notice.keepWhile(token);
    assert.ok(notice.current);
    notice.keepWhile({});
    assert.equal(notice.current, null);
  });

  it('undoes once, and clears before it runs', () => {
    const { notice } = make();
    const seen = [];
    notice.show({
      title: 'one',
      undo: () => {
        seen.push(notice.current);
      },
    });
    notice.undo();
    notice.undo();
    assert.deepEqual(seen, [null]);
  });
});
