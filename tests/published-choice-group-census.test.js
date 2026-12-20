/**
 * The module sheet and every component style against the published `ChoiceGroup`: every selector
 * naming its root, which of those a published group can match, and that each one it can match
 * draws alike under any ancestor, so a companion's group under a bare `.fabricate` draws as the
 * Manager's.
 * Limit: the census shares `published-component-manifest.test.js`'s sheet-reach limits.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  entryNamed,
  placementFaults,
  shippedCensus,
  spelledStrings,
} from './helpers/publishedComponentCensus.js';
import { SHIPPED, gatedRoot } from './helpers/publishedComponentGate.js';

const COMPONENT = 'src/ui/svelte/components/ChoiceGroup.svelte';

/** The published group's root: the box's state classes beside it, and no ancestor above it. */
const GROUP = Object.freeze({
  root: 'fabricate-choice-group',
  writable: new Set([
    'manager-recipe-ingredient-requirement',
    'has-alternatives',
    'is-result-group',
  ]),
  ancestors: new Set(),
  drawsChildren: true,
  disables: false,
  undrawn: new Set(),
});

const SHEET = 'styles/fabricate-manager-recipe-editor.css';
/** The container the members' narrow-width rules query, which the group's own list declares. */
const MEMBERS_CONTAINER = 'fabricate-result-members';
/** A member row, or a row inside a member's All-of box, which wraps against the same list. */
const MEMBERS =
  `${SHEET}: .fabricate-choice-group :is(.manager-recipe-result-group-members > .is-result, ` +
  '.manager-recipe-result-group-members [data-recipe-all-of-part] > .is-result)';
const CONTROLS = `${MEMBERS} > .manager-recipe-option-controls`;
/** The rules that sit inside `@container fabricate-result-members`, which reads the group's own box. */
const MEMBER_CONTAINER_RULES = Object.freeze([
  MEMBERS,
  `${MEMBERS}::after`,
  CONTROLS,
  `${CONTROLS} > *`,
  `${CONTROLS} > .manager-recipe-option-remove`,
  `${CONTROLS} > :is(.manager-recipe-option-divider, .manager-recipe-range-cell)`,
  `${CONTROLS} > .manager-recipe-option-invalid`,
]);

const census = () => shippedCensus(GROUP, 'ChoiceGroup');
const reaching = () => census().filter(({ safe }) => !safe);

describe('the module sheet and every component style against the published ChoiceGroup', () => {
  it('names its root in 42 selectors, every one of which a published group can match', () => {
    assert.equal(census().length, 42);
    assert.equal(reaching().length, 42, 'each class after the root is one the group draws');
  });

  it('draws a published group alike under any ancestor, its container rules reading its own list', () => {
    assert.deepEqual(placementFaults(reaching(), GROUP, MEMBER_CONTAINER_RULES), []);
    const held = reaching().filter(({ within }) => within.includes('@container'));
    assert.deepEqual(
      held.map(({ written }) => written),
      MEMBER_CONTAINER_RULES,
      'the pinned rules are exactly those a container query holds'
    );
    const declared = census().filter(({ rule }) =>
      rule.block.children.some(
        ({ property, value }) =>
          property === 'container' && JSON.stringify(value).includes(MEMBERS_CONTAINER)
      )
    );
    assert.deepEqual(
      declared.map(({ written }) => written),
      [`${SHEET}: .fabricate-choice-group .manager-recipe-result-group-members`],
      'the queried container is the group’s own members list, so no ancestor of the group answers it'
    );
  });

  it('fails a container rule it does not pin', () => {
    assert.ok(
      placementFaults(reaching(), GROUP, MEMBER_CONTAINER_RULES.slice(1)).includes(
        `${MEMBERS} sits inside @container`
      )
    );
  });

  it('publishes no class, and states the fabricate root', () => {
    const entry = entryNamed('ChoiceGroup');
    assert.ok(!Object.hasOwn(entry.props, 'class'), 'a published class reopens the census');
    assert.equal(gatedRoot(entry), 'fabricate');
  });

  it('spells its root and the requirement class the census reads', () => {
    const tokens = new Set(
      spelledStrings(COMPONENT, SHIPPED).flatMap((spelled) => spelled.split(/\s+/))
    );
    for (const name of [GROUP.root, 'manager-recipe-ingredient-requirement']) {
      assert.ok(tokens.has(name), `${COMPONENT} spells ${name}`);
    }
  });
});
