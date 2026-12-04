/**
 * Issue 3206: the player rail and actor bar paint `--fab-bg-1`, and the rail's count pip is ringed
 * in that same ground. `RAIL_GROUND` and `BAR_GROUND` are named by hand from `NavSidebar.svelte`
 * and `ActorSelectTopBar.svelte`, so a new layer between the rail or bar and the shell needs a
 * matching edit here; `declaredToken` fails unless each selector declares exactly one background,
 * and that a palette token.
 * (b) and (c) gate by value; on main the whole file fails at ground resolution, because the old
 * rail ground was translucent. (a) does not pin the rail to `--fab-bg-1`, nor prove the ring's 2px
 * width or runtime paint; `fabricate-app-root-mounted.test.js` covers those.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn, splitSelectorList } from '../helpers/styleBlockScan.js';
import {
  propertiesOf,
  shortfalls,
  themePalettes,
  tokenReader,
} from '../helpers/themePaletteContrast.js';

const NAV = 'src/ui/svelte/components/NavSidebar.svelte';
const ACTOR_BAR = 'src/ui/svelte/apps/ActorSelectTopBar.svelte';
const APP_ROOT = 'src/ui/svelte/apps/FabricateAppRoot.svelte';
const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const token = tokenReader(corpus);

const RAIL_GROUND = [token(NAV, '.fabricate-app-nav', 'background')];
const BAR_GROUND = [token(ACTOR_BAR, '.fabricate-app-actor-bar', 'background')];

/** The one token a rule's single-shadow `box-shadow: 0 0 0 2px var(--fab-*)` names. */
function ringToken(css, selector) {
  const values = rulesIn(css)
    .filter((rule) => splitSelectorList(rule.selector).includes(selector))
    .map((rule) => propertiesOf(rule).get('box-shadow'))
    .filter(Boolean);
  assert.equal(values.length, 1, `${selector} declares box-shadow ${values.length} times`);
  const name = values[0].match(/^0 0 0 2px var\((--fab-[\w-]+)\)$/u)?.[1];
  assert.ok(name, `${selector} box-shadow is not one 2px token ring: ${values[0]}`);
  return name;
}

test("the pip's ring is the rail's ground token", () => {
  const ring = ringToken(corpus['styles/fabricate.css'], '.fabricate-nav .fabricate-app-nav-count');
  assert.deepEqual([ring], RAIL_GROUND);
});

test('--fab-success clears 3:1 on the rail ground in all seven palettes', () => {
  assert.deepEqual(shortfalls(themes, '--fab-success', RAIL_GROUND, 3), []);
});

test('--fab-text-muted clears 4.5:1 on the rail ground in all seven palettes', () => {
  assert.deepEqual(shortfalls(themes, '--fab-text-muted', RAIL_GROUND), []);
});

test('--fab-text clears 4.5:1 on the actor bar ground in all seven palettes', () => {
  assert.deepEqual(shortfalls(themes, '--fab-text', BAR_GROUND), []);
});

test('the actor bar and the Journal clock topbar each declare --fab-bg-1', () => {
  assert.deepEqual(BAR_GROUND, ['--fab-bg-1']);
  assert.equal(
    token(APP_ROOT, '.fabricate-app-topbar.has-journal-clock', 'background'),
    '--fab-bg-1'
  );
});

// Not gated: the active label (--fab-accent on --fab-surface-active over --fab-bg-1) is 4.31:1 in
// ironblood-forge (short on main already) and 4.54:1 in hearth-herb; the other five clear 6:1.
