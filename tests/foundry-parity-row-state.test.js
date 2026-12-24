/**
 * The parity rows' shared state helpers: a world made once is never kept failed, and an absence
 * is read only after the screen shows it has settled.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PARITY_ROW_CODES,
  expectSettledAbsence,
  leftNothing,
  once,
} from '../scripts/foundry-smoke/parity/rowState.mjs';

describe('a world made once', () => {
  it('is made once while it holds', async () => {
    const c = {};
    let made = 0;
    const make = async () => {
      made += 1;
      return made;
    };
    assert.equal(await once(c, 'world', make), 1);
    assert.equal(await once(c, 'world', make), 1, 'a made world is kept');
    assert.equal(made, 1);
  });

  it('is made again only after a failure that left nothing behind', async () => {
    const c = {};
    let made = 0;
    const make = async () => {
      made += 1;
      if (made === 1) throw leftNothing(new Error('the GM client is not ready'));
      return made;
    };
    await assert.rejects(once(c, 'world', make), /not ready/);
    assert.equal(c.world, undefined, 'a failure that wrote nothing is not kept');
    assert.equal(await once(c, 'world', make), 2);
  });

  it('fails for good after a failure that wrote, naming its cause, and never makes it again', async () => {
    const c = {};
    let made = 0;
    const make = async () => {
      made += 1;
      throw new Error('the slice write was refused');
    };
    await assert.rejects(once(c, 'world', make), /slice write was refused/);
    await assert.rejects(once(c, 'world', make), {
      failedWorld: 'world',
      firstCause: 'the slice write was refused',
    });
    assert.equal(made, 1);
  });

  it('fails for good when its make outlasts the budget, carrying the work to wait for', async () => {
    const c = { worldBudgetMs: 20 };
    let land;
    let made = 0;
    const make = () => {
      made += 1;
      return new Promise((resolve) => {
        land = resolve;
      });
    };
    const error = await once(c, 'world', make).catch((error_) => error_);
    assert.equal(error.timedOutWorld, 'world');
    assert.ok(error.straggler instanceof Promise, 'the walk can wait for the late work');
    land('late');
    assert.equal(await error.straggler, 'late');
    // A world that never settled in time stays failed, even once its make lands.
    await assert.rejects(once(c, 'world', make), {
      failedWorld: 'world',
      firstCause: error.message,
    });
    assert.equal(made, 1);
  });

  it('fails a world made over a failed one at once, naming the first cause', async () => {
    const c = {};
    await assert.rejects(
      once(c, 'inner', async () => {
        throw new Error('the reload never came back');
      })
    );
    let outerMade = 0;
    const outer = () =>
      once(c, 'outer', async () => {
        outerMade += 1;
        return once(c, 'inner', async () => 'never');
      });
    const inner = await outer().catch((error) => error);
    assert.equal(inner.failedWorld, 'inner');
    assert.equal(inner.firstCause, 'the reload never came back');
    await assert.rejects(outer(), { failedWorld: 'outer', firstCause: inner.message });
    assert.equal(outerMade, 1);
  });

  it('answers a world a context already holds', async () => {
    const c = { world: Promise.resolve('given') };
    assert.equal(await once(c, 'world', () => 'made'), 'given');
  });
});

describe('an absence check', () => {
  const page = (found) => {
    const events = [];
    return {
      events,
      locator: (selector) => ({
        first: () => ({
          waitFor: async () => {
            events.push(`wait ${selector}`);
          },
        }),
      }),
      evaluate: async (fn, selectors) => {
        events.push(`read ${fn.name}`);
        return selectors.filter((selector) => found.includes(selector));
      },
    };
  };

  it('waits for the settled sign before it reads, and fails on anything it finds', async () => {
    const clear = page([]);
    const note = await expectSettledAbsence(clear, {
      settled: '.rows',
      absent: ['.notice', '.chip'],
      what: 'the library',
    });
    assert.deepEqual(clear.events, ['wait .rows', 'read matching']);
    assert.match(note, /nothing matches \.notice; nothing matches \.chip/);
    await assert.rejects(
      expectSettledAbsence(page(['.chip']), {
        settled: '.rows',
        absent: ['.notice', '.chip'],
        what: 'the library',
      }),
      { code: PARITY_ROW_CODES.ASSERTION_FALSE, failed: ['nothing matches .chip'] }
    );
  });
});
