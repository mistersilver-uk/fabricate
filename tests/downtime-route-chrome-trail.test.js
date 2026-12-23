/**
 * A companion's runtime breadcrumb trail: `setRouteChrome({ breadcrumbs })` validation, the trail
 * model the header draws, and a crumb's action through the live mount's navigation guard.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeRouteChrome, ROUTE_CHROME_MAX_CRUMBS } from '../src/ui/managerExtensions.js';
import { downtimeTrail } from '../src/ui/svelte/apps/manager/downtime/downtimeTrail.js';
import { createRouteChromeChannel } from '../src/ui/svelte/apps/manager/downtime/routeChromeChannel.js';

const contextFor = (tabId) => Object.freeze({ tabId });

/** A channel with one live mount, whose `navigateToTab` moves are recorded. */
function liveChannel() {
  const errors = [];
  const moves = [];
  const channel = createRouteChromeChannel({
    reportError: (...args) => {
      errors.push(args);
    },
    onNavigate: (tabId) => {
      const answer = channel.confirmNavigation('tab');
      moves.push({ tabId, asked: answer !== undefined });
      return true;
    },
  });
  const context = contextFor('activities');
  channel.beginMount(context);
  return { channel, context, errors, moves };
}

/** The Lantern Board trail, each action recording its own label into `selected`. */
function lanternTrail(selected, onBoard = () => {}) {
  return [
    {
      label: 'Boards & people',
      onSelect: () => {
        selected.push('Boards & people');
      },
    },
    {
      label: 'The Lantern Board',
      onSelect: () => {
        selected.push('The Lantern Board');
        onBoard();
      },
    },
    { label: 'The Beast of Blackwood' },
  ];
}

test('a trail is copied, frozen and kept in order', () => {
  const crumbs = lanternTrail([]);
  const chrome = normalizeRouteChrome({ title: 'The Beast of Blackwood', breadcrumbs: crumbs });
  assert.deepEqual(
    chrome.breadcrumbs.map((crumb) => crumb.label),
    crumbs.map((crumb) => crumb.label)
  );
  assert.ok(Object.isFrozen(chrome.breadcrumbs) && chrome.breadcrumbs.every(Object.isFrozen));
  assert.notEqual(chrome.breadcrumbs[0], crumbs[0], 'the companion keeps its own objects');
  assert.equal(chrome.breadcrumbs[0].onSelect, crumbs[0].onSelect);
  assert.ok(!Object.hasOwn(chrome.breadcrumbs[2], 'onSelect'));
});

test('a malformed trail is refused as a TypeError', () => {
  const tooLong = Array.from({ length: ROUTE_CHROME_MAX_CRUMBS + 1 }, (_, index) => ({
    label: `Crumb ${index}`,
  }));
  for (const breadcrumbs of [
    [],
    tooLong,
    'Boards',
    [null],
    [{ label: '' }],
    [{ label: 'Board', href: 'https://example.com' }],
    [{ label: 'Board', onSelect: 'open' }, { label: 'Leaf' }],
    [{ label: 'Board' }, { label: 'Leaf', onSelect: () => {} }],
  ]) {
    assert.throws(
      () => normalizeRouteChrome({ breadcrumbs }),
      TypeError,
      JSON.stringify(breadcrumbs)
    );
  }
});

test('breadcrumb and breadcrumbs together are refused, and each alone is accepted', () => {
  const breadcrumbs = [{ label: 'Board' }];
  assert.throws(() => normalizeRouteChrome({ breadcrumb: 'Leaf', breadcrumbs }), TypeError);
  assert.equal(normalizeRouteChrome({ breadcrumb: 'Leaf' }).breadcrumb, 'Leaf');
  assert.equal(normalizeRouteChrome({ breadcrumbs }).breadcrumbs.length, 1);
});

test('the trail model takes a whole trail, or the tab crumb and a distinct single leaf', () => {
  const chrome = normalizeRouteChrome({ breadcrumbs: [{ label: 'Board' }] });
  assert.deepEqual(downtimeTrail({ tabCrumb: 'Crew', chrome, canReselect: true }), {
    crumbs: chrome.breadcrumbs,
  });
  assert.deepEqual(
    downtimeTrail({ tabCrumb: 'Crew', chrome: { breadcrumb: 'Marn' }, canReselect: true }),
    { tabCrumb: 'Crew', leafCrumb: 'Marn', tabNavigable: true }
  );
  assert.deepEqual(
    downtimeTrail({ tabCrumb: 'Crew', chrome: { breadcrumb: 'Crew' }, canReselect: true }),
    { tabCrumb: 'Crew', leafCrumb: '', tabNavigable: false }
  );
  assert.deepEqual(downtimeTrail({ tabCrumb: 'Crew', chrome: null, canReselect: false }), {
    tabCrumb: 'Crew',
    leafCrumb: '',
    tabNavigable: false,
  });
});

test('a crumb runs its action once the guard allows, and the guard is asked as a crumb', async () => {
  const { channel, context } = liveChannel();
  const selected = [];
  const reasons = [];
  let answer = true;
  channel.onBeforeNavigate(context, ({ reason }) => {
    reasons.push(reason);
    return answer;
  });
  channel.setChrome(context, { breadcrumbs: lanternTrail(selected) });
  const [boards] = channel.chrome.breadcrumbs;

  assert.equal(channel.selectCrumb(boards), true);
  answer = false;
  assert.equal(channel.selectCrumb(boards), false, 'a veto keeps the GM where they are');
  answer = Promise.resolve(true);
  assert.equal(await channel.selectCrumb(boards), true, 'an async answer is awaited');
  assert.deepEqual(selected, ['Boards & people', 'Boards & people']);
  assert.deepEqual(reasons, ['crumb', 'crumb', 'crumb']);
});

test('a crumb with no guard runs at once, and a tab move its action makes is not asked again', () => {
  const { channel, context, moves } = liveChannel();
  const selected = [];
  channel.setChrome(context, {
    breadcrumbs: lanternTrail(selected, () => channel.navigate(context, 'boards')),
  });
  assert.equal(channel.selectCrumb(channel.chrome.breadcrumbs[1]), true);
  assert.deepEqual(selected, ['The Lantern Board']);

  channel.onBeforeNavigate(context, () => true);
  channel.selectCrumb(channel.chrome.breadcrumbs[1]);
  assert.deepEqual(moves, [
    { tabId: 'boards', asked: false },
    { tabId: 'boards', asked: false },
  ]);
  assert.equal(channel.navigate(context, 'boards'), true);
  assert.equal(moves.at(-1).asked, true, 'a move outside a crumb is asked as before');
});

test('a throwing crumb is contained and reported', () => {
  const { channel, context, errors } = liveChannel();
  const failure = new Error('crumb failure');
  channel.setChrome(context, {
    breadcrumbs: [
      {
        label: 'Board',
        onSelect: () => {
          throw failure;
        },
      },
      { label: 'Leaf' },
    ],
  });
  assert.equal(channel.selectCrumb(channel.chrome.breadcrumbs[0]), false);
  assert.equal(errors.length, 1);
  assert.equal(errors[0][1], failure, 'the error the crumb threw is the one reported');
});

test('a crumb of a replaced trail, an ended mount, or a mount ended while asking runs nothing', async () => {
  const { channel, context } = liveChannel();
  const selected = [];
  channel.setChrome(context, { breadcrumbs: lanternTrail(selected) });
  const stale = channel.chrome.breadcrumbs[0];
  channel.setChrome(context, { breadcrumbs: lanternTrail(selected) });
  assert.equal(channel.selectCrumb(stale), false, 'a crumb the trail no longer holds');
  assert.equal(channel.selectCrumb(channel.chrome.breadcrumbs[2]), false, 'the inert leaf');

  let release;
  channel.onBeforeNavigate(context, () => new Promise((resolve) => (release = resolve)));
  const pending = channel.selectCrumb(channel.chrome.breadcrumbs[0]);
  channel.endMount(context);
  release(true);
  assert.equal(await pending, false, 'the GM left while the guard was asking');
  assert.equal(channel.chrome, null, 'the trail ends with its mount');
  assert.deepEqual(selected, []);
});

test('a crumb whose trail was replaced while the guard was answering runs nothing', async () => {
  const { channel, context } = liveChannel();
  const selected = [];
  let release;
  channel.onBeforeNavigate(context, () => new Promise((resolve) => (release = resolve)));
  channel.setChrome(context, { breadcrumbs: lanternTrail(selected) });
  const pending = channel.selectCrumb(channel.chrome.breadcrumbs[0]);
  channel.setChrome(context, { breadcrumbs: lanternTrail(selected) });
  release(true);
  assert.equal(await pending, false);
  assert.deepEqual(selected, []);
});

test('a crumb pressed again while the guard is answering runs once', async () => {
  const { channel, context } = liveChannel();
  const selected = [];
  let asked = 0;
  let release;
  channel.onBeforeNavigate(context, () => {
    asked += 1;
    return new Promise((resolve) => (release = resolve));
  });
  channel.setChrome(context, { breadcrumbs: lanternTrail(selected) });
  const [boards, board] = channel.chrome.breadcrumbs;
  const first = channel.selectCrumb(boards);
  const again = channel.selectCrumb(boards);
  const other = channel.selectCrumb(board);
  release(true);
  assert.deepEqual(await Promise.all([first, again, other]), [true, true, true]);
  assert.deepEqual(selected, ['Boards & people']);
  assert.equal(asked, 1);
});

test('a crumb whose action closes the Manager still asks the guard about closing', () => {
  const { channel, context } = liveChannel();
  const reasons = [];
  const answers = [];
  channel.onBeforeNavigate(context, ({ reason }) => {
    reasons.push(reason);
    return reason !== 'close';
  });
  channel.setChrome(context, {
    breadcrumbs: [
      {
        label: 'Close',
        onSelect: () => {
          answers.push(channel.confirmNavigation('close'));
        },
      },
      { label: 'Leaf' },
    ],
  });
  assert.equal(channel.selectCrumb(channel.chrome.breadcrumbs[0]), true);
  assert.deepEqual(reasons, ['crumb', 'close']);
  assert.deepEqual(answers, [false], 'the guard refused the close');
});
