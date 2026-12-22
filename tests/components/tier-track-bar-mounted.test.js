/**
 * `<TierTrack layout="bar">`: one `FillBar` per tier, a reached tier full, the current tier at
 * `progress` and an ahead tier empty, each bar named by its tier and announcing its state.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tier-track-bar-',
  compiledModules: ['Chip', 'FillBar', 'TierTrack'].map(component),
  componentPath: component('TierTrack'),
  rootClass: 'companion-sheet',
});

const LABELS = Object.freeze({
  ariaLabel: 'Standing with the Guild',
  currentLabel: 'You are here',
  reachedLabel: 'Reached',
  aheadLabel: 'Ahead',
});

const RANKS = Object.freeze([
  { name: 'Stranger', figure: '0' },
  { name: 'Ally', figure: '+5' },
  { name: 'Sworn friend', figure: '+12', valence: 'neutral' },
  { name: 'Champion', figure: '+20', valence: 'negative' },
]);

const mount = (props) =>
  harness.mount({ ...LABELS, layout: 'bar', tiers: RANKS, currentIndex: 1, ...props });
const items = (target) => [...target.querySelectorAll(':scope .fab-tier-track-list > li')];
const barOf = (li) => li.querySelector('[role="progressbar"]');
const widthOf = (li) => li.querySelector('.fab-fill-bar-fill').style.width;
const fills = (target) => items(target).map(widthOf);
const textOf = (node) => node.textContent.replaceAll(/\s+/g, ' ').trim();

describe('TierTrack, bar layout', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('draws one FillBar per tier on a root that reads is-bar', async () => {
    const target = await mount({ progress: 40 });
    const root = target.querySelector(':scope > div.fab-tier-track');
    assert.ok(root.classList.contains('is-bar'), 'the root carries is-bar');
    assert.equal(items(target).length, RANKS.length);
    for (const li of items(target)) {
      assert.equal(li.querySelectorAll('.fab-fill-bar').length, 1, 'one FillBar a tier');
      assert.ok(!li.querySelector('.manager-chip'), 'no chip in the bar layout');
    }
  });

  it('fills a reached tier full, the current tier at progress and an ahead tier empty', async () => {
    const target = await mount({ progress: 40 });
    assert.deepEqual(fills(target), ['100%', '40%', '0%', '0%']);
  });

  it('reads progress as 0 when it is omitted', async () => {
    const target = await mount({});
    assert.deepEqual(fills(target), ['100%', '0%', '0%', '0%']);
  });

  for (const [given, expected] of [
    [150, '100%'],
    [-30, '0%'],
    [Infinity, '100%'],
    [-Infinity, '0%'],
    [NaN, '0%'],
    ['60', '0%'],
    [null, '0%'],
    [undefined, '0%'],
    [{}, '0%'],
    [0, '0%'],
    [100, '100%'],
  ]) {
    it(`reads progress ${String(given)} as ${expected} on the current tier`, async () => {
      const target = await mount({ progress: given });
      assert.equal(widthOf(items(target)[1]), expected);
      assert.equal(
        barOf(items(target)[1]).getAttribute('aria-valuenow'),
        expected.slice(0, -1),
        'the announced value is the clamped reading'
      );
    });
  }

  it('does not move a reached or ahead tier with progress', async () => {
    const target = await mount({ progress: 77 });
    const [first, , third, fourth] = items(target);
    assert.deepEqual([widthOf(first), widthOf(third), widthOf(fourth)], ['100%', '0%', '0%']);
  });

  it('reads progress in the bar layout alone', async () => {
    const target = await mount({ layout: 'row', progress: 40 });
    assert.ok(!target.querySelector('.fab-fill-bar'), 'row draws no bar');
  });

  it('descending: reached from the current tier to the end, ahead before it', async () => {
    const target = await mount({ direction: 'descending', currentIndex: 2, progress: 25 });
    assert.deepEqual(fills(target), ['0%', '0%', '25%', '100%']);
  });

  it('reaches nothing at currentIndex -1', async () => {
    const target = await mount({ currentIndex: -1, progress: 50 });
    assert.deepEqual(fills(target), ['0%', '0%', '0%', '0%']);
    assert.ok(
      items(target).every((li) => !li.hasAttribute('aria-current')),
      'none is current'
    );
  });

  it('marks only the current tier aria-current="step"', async () => {
    const target = await mount({});
    assert.deepEqual(
      items(target).map((li) => li.getAttribute('aria-current')),
      [null, 'step', null, null]
    );
  });

  it('names each bar by its tier and announces the current, reached or ahead label', async () => {
    const target = await mount({ progress: 40 });
    const bars = items(target).map(barOf);
    assert.deepEqual(
      bars.map((bar) => bar.getAttribute('aria-label')),
      ['Stranger', 'Ally', 'Sworn friend', 'Champion']
    );
    assert.deepEqual(
      bars.map((bar) => bar.getAttribute('aria-valuetext')),
      ['Reached', 'You are here', 'Ahead', 'Ahead']
    );
  });

  it('reports the fill as the bar value between 0 and 100', async () => {
    const target = await mount({ progress: 40.4 });
    const bars = items(target).map(barOf);
    assert.deepEqual(
      bars.map((bar) => bar.getAttribute('aria-valuenow')),
      ['100', '40', '0', '0']
    );
    assert.ok(bars.every((bar) => bar.getAttribute('aria-valuemin') === '0'));
    assert.ok(bars.every((bar) => bar.getAttribute('aria-valuemax') === '100'));
  });

  it('draws the caption as "name figure" and bolds only the current tier', async () => {
    const target = await mount({});
    const lis = items(target);
    assert.deepEqual(
      lis.map((li) => textOf(li.querySelector('.fab-tier-track-caption'))),
      ['Stranger 0', 'Ally +5', 'Sworn friend +12', 'Champion +20']
    );
    assert.deepEqual(
      lis.map((li) => li.classList.contains('is-current')),
      [false, true, false, false]
    );
  });

  it('draws the name alone when a tier has no figure', async () => {
    const target = await mount({ tiers: [{ name: 'Thorpe' }, { name: 'Hamlet' }] });
    const captions = items(target).map((li) => li.querySelector('.fab-tier-track-caption'));
    assert.deepEqual(captions.map(textOf), ['Thorpe', 'Hamlet']);
    assert.ok(captions.every((caption) => !caption.querySelector('.fab-tier-track-figure')));
  });

  it('hides the caption name from assistive technology and keeps the figure', async () => {
    const target = await mount({});
    const caption = items(target)[1].querySelector('.fab-tier-track-caption');
    assert.equal(caption.firstElementChild.getAttribute('aria-hidden'), 'true');
    assert.ok(!caption.querySelector('.fab-tier-track-figure').hasAttribute('aria-hidden'));
  });

  it('tones a reached tier by valence and an ahead tier neutral', async () => {
    const target = await mount({ currentIndex: 3 });
    const tones = items(target).map((li) =>
      li.querySelector('.fab-fill-bar').getAttribute('data-fill-bar-tone')
    );
    assert.deepEqual(tones, ['success', 'success', 'neutral', 'danger']);
    await harness.setProps({ currentIndex: 0 });
    assert.deepEqual(
      items(target)
        .slice(1)
        .map((li) => li.querySelector('.fab-fill-bar').getAttribute('data-fill-bar-tone')),
      ['neutral', 'neutral', 'neutral']
    );
  });

  it('draws the hint beneath the list as the distance remaining', async () => {
    const target = await mount({ hint: '7 more to Sworn friend' });
    const hint = target.querySelector(':scope .fab-tier-track > ol + p.fab-tier-track-hint');
    assert.equal(textOf(hint), '7 more to Sworn friend');
  });

  it('skips a tier that is not a plain object and keeps reading indices as passed', async () => {
    const target = await mount({
      tiers: [{ name: 'Low' }, null, { name: 'Mid' }, { name: 'High' }],
      currentIndex: 2,
      progress: 10,
    });
    assert.deepEqual(fills(target), ['100%', '10%', '0%']);
  });

  it('moves the fill on an update on the same root node', async () => {
    const target = await mount({ progress: 20 });
    const root = target.querySelector('.fab-tier-track');
    await harness.setProps({ progress: 80, currentIndex: 2 });
    assert.ok(target.querySelector('.fab-tier-track') === root, 'the root node is kept');
    assert.deepEqual(fills(target), ['100%', '100%', '80%', '0%']);
  });
});
