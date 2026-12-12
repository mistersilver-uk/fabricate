/**
 * Coverage for the shared crafting-system label disambiguation
 * (`src/ui/svelte/util/systemDisambiguation.js`).
 */

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildSystemLabelMap,
  systemDisplayLabel,
  pickDefaultSystemId
} from '../../src/ui/svelte/util/systemDisambiguation.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const SUFFIX_KEY = 'FABRICATE.System.Disambiguation.Suffix';
const HINT_LENGTH = 8;
const suffixed = (name, id) => rendered(SUFFIX_KEY, { name, hint: id.slice(0, HINT_LENGTH) });

let restore;
before(() => {
  restore = installKeyedI18n({ fillSlots: true });
});
after(() => restore?.());

test('leaves a unique system name untouched', () => {
  const systems = [
    { id: 'alpha-id', name: 'Alchemy' },
    { id: 'beta-id', name: 'Smithing' }
  ];
  const labels = buildSystemLabelMap(systems);
  assert.equal(labels.get('alpha-id'), 'Alchemy');
  assert.equal(labels.get('beta-id'), 'Smithing');
});

test('appends an id-fragment disambiguator only to colliding names', () => {
  const systems = [
    { id: 'aaaa1111zzzz', name: 'Herbalism' },
    { id: 'bbbb2222zzzz', name: 'Herbalism' },
    { id: 'unique-id', name: 'Cooking' }
  ];
  const [first, second, unique] = systems;
  const labels = buildSystemLabelMap(systems);
  assert.equal(labels.get(first.id), suffixed(first.name, first.id));
  assert.equal(labels.get(second.id), suffixed(second.name, second.id));
  // The hint is the leading id fragment, so the two siblings carry distinct hints.
  assert.notEqual(labels.get(first.id), labels.get(second.id));
  assert.equal(labels.get(unique.id), unique.name);
});

test('treats names as colliding case-insensitively and ignoring surrounding whitespace', () => {
  const systems = [
    { id: 'a1234567890', name: 'Herbalism' },
    { id: 'b1234567890', name: '  herbalism ' }
  ];
  const labels = buildSystemLabelMap(systems);
  const [first, second] = systems;
  assert.equal(labels.get(first.id), suffixed(first.name, first.id));
  assert.equal(labels.get(second.id), suffixed(second.name, second.id));
});

test('falls back to the id when a system has no name', () => {
  const systems = [
    { id: 'no-name-id', name: '' },
    { id: 'named-id', name: 'Named' }
  ];
  const labels = buildSystemLabelMap(systems);
  assert.equal(labels.get('no-name-id'), 'no-name-id');
});

test('systemDisplayLabel reads the map, falling back to the system name', () => {
  const systems = [{ id: 'x-id', name: 'Solo' }];
  const labels = buildSystemLabelMap(systems);
  assert.equal(systemDisplayLabel({ id: 'x-id', name: 'Solo' }, labels), 'Solo');
  // No map entry -> falls back to the system's own name.
  assert.equal(systemDisplayLabel({ id: 'missing', name: 'Fallback' }, new Map()), 'Fallback');
});

test('pickDefaultSystemId prefers a source-bearing system over an empty duplicate', () => {
  const systems = [
    { id: 'empty-id', name: 'Herbalism' },
    { id: 'sourced-id', name: 'Herbalism' }
  ];
  const hasSources = (id) => id === 'sourced-id';
  assert.equal(pickDefaultSystemId(systems, hasSources), 'sourced-id');
});

test('pickDefaultSystemId falls back to the first system when none have sources', () => {
  const systems = [
    { id: 'first-id', name: 'A' },
    { id: 'second-id', name: 'B' }
  ];
  assert.equal(pickDefaultSystemId(systems, () => false), 'first-id');
});

test('pickDefaultSystemId falls back to the first system when no predicate is supplied', () => {
  const systems = [{ id: 'first-id', name: 'A' }, { id: 'second-id', name: 'B' }];
  assert.equal(pickDefaultSystemId(systems), 'first-id');
});

test('pickDefaultSystemId returns an empty string for an empty list', () => {
  assert.equal(pickDefaultSystemId([], () => true), '');
  assert.equal(pickDefaultSystemId(null), '');
});
