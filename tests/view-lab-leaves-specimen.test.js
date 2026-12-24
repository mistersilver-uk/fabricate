/**
 * The published leaves specimen against the manifest: it mounts every published component but the
 * ones another specimen draws in a fixture of its own, and checks the containment of each mount.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { getCaseById } from '../scripts/lib/viewLabCases.js';
import { PUBLISHED_COMPONENT_MANIFEST } from '../src/ui/publishedComponentManifest.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { componentAstOf } from './helpers/parsedSource.js';

/** The published components a specimen other than the leaves one draws, each in a fixture of its own. */
const SPECIMENED_ELSEWHERE = new Set([
  'TierTrack',
  'StatusToggle',
  'Stepper',
  'SearchField',
  'Select',
  'StageBars',
  'Field',
  'Well',
  'Callout',
  'IconButton',
  'EditorTabs',
  'RadioCardGroup',
  'SegmentedControl',
  'Pagination',
  'IconPicker',
  'ActionMenu',
  'Modal',
  'ToggleCard',
  'SelectionCheckbox',
  'Disclosure',
  'Typeahead',
  'Popover',
  'TintSwatches',
  'PickerRow',
  'KindAdder',
  'RollDataExpressionInput',
  'ChoiceGroup',
  'DurationField',
  'EditorValidationSurface',
  'DataTable',
  'SetPicker',
  'ArmedDangerButton',
  'LogList',
  'WorldClockChip',
  'FilterBar',
  'TreeTable',
  'PageHeader',
  'KickerHeading',
]);

test('the leaves specimen mounts every published component but TierTrack, StatusToggle, Stepper, SearchField, Select, StageBars, Field, Well, Callout, IconButton, EditorTabs, RadioCardGroup, SegmentedControl, Pagination, IconPicker, ActionMenu, Modal, ToggleCard, SelectionCheckbox, Disclosure, Typeahead, Popover and TintSwatches, PickerRow, KindAdder, RollDataExpressionInput, ChoiceGroup, DurationField, EditorValidationSurface, DataTable, SetPicker, ArmedDangerButton, LogList, WorldClockChip, FilterBar, TreeTable, PageHeader and KickerHeading and checks the containment of each mount, nested ones included', () => {
  const { instance } = componentAstOf('tests/view-lab/fixtures/PublishedLeaves.svelte');
  const mounts = instance.content.body
    .flatMap((node) => node.declarations ?? [])
    .find((declarator) => declarator.id.name === 'MOUNTS');
  const nameOf = (mount) => mount.elements[0].value;
  const outer = mounts.init.arguments[0].elements;
  const hasType = (node, test) =>
    node !== null &&
    typeof node === 'object' &&
    (test(node) || Object.values(node).some((child) => hasType(child, test)));
  const { fragment } = componentAstOf('tests/view-lab/fixtures/PublishedLeaves.svelte');
  assert.ok(
    hasType(
      fragment,
      (node) => node.type === 'Attribute' && node.name === 'data-published' && node.value !== true
    ),
    'the fixture writes data-published on a section'
  );
  assert.ok(
    hasType(
      instance,
      (node) =>
        node.type === 'MemberExpression' &&
        node.property?.name === 'nested' &&
        node.object?.property?.name === 'dataset'
    ),
    'the fixture writes dataset.nested on each nested target'
  );
  const mounted = outer.map(nameOf);
  const isFiltered = (mount) =>
    mount.elements[1].properties.some(
      ({ key, value }) => key.name === 'filtered' && value.value === true
    );
  const HOST_ROOTS = {
    Rail: () => '.fab-rail',
    InspectorCard: () => '.fabricate-card',
    EmptyState: (mount) =>
      isFiltered(mount) ? '.manager-empty.is-filtered' : '.manager-empty:not(.is-filtered)',
  };
  const nested = outer.flatMap((mount) =>
    (mount.elements[2]?.elements ?? []).map((inner) => [
      nameOf(mount),
      nameOf(inner),
      HOST_ROOTS[nameOf(mount)](mount),
    ])
  );
  const meterMounts = [
    ...outer,
    ...outer.flatMap((mount) => mount.elements[2]?.elements ?? []),
  ].filter((mount) => nameOf(mount) === 'Meter');
  assert.equal(
    meterMounts.filter((mount) =>
      mount.elements[1].properties.some((property) => property.key.name === 'valueText')
    ).length,
    1,
    'exactly one Meter mount carries valueText, so .fab-meter[aria-valuetext] names one element'
  );
  assert.deepEqual(
    nested,
    [
      ['Rail', 'Meter', '.fab-rail'],
      ['Rail', 'InfoStrip', '.fab-rail'],
      ['InspectorCard', 'Kicker', '.fabricate-card'],
      ['InspectorCard', 'StatBox', '.fabricate-card'],
      ['EmptyState', 'Button', '.manager-empty:not(.is-filtered)'],
      ['EmptyState', 'Button', '.manager-empty.is-filtered'],
    ],
    'the mounts the fixture makes inside a content slot, in fixture order, each with its host root'
  );
  const drawn = [...mounted, ...nested.map(([, name]) => name)];
  assert.deepEqual(
    [...new Set(drawn)].sort(byCodePoint),
    PUBLISHED_COMPONENT_MANIFEST.map((entry) => entry.name)
      .filter((name) => !SPECIMENED_ELSEWHERE.has(name))
      .sort(byCodePoint),
    'every published component but TierTrack and StatusToggle, which other specimens draw, and no other'
  );
  const { expectContained } = getCaseById('manager-published-leaves-specimen');
  const [{ container: ground }] = expectContained;
  const wrappedChip = `${ground} > section > div > .manager-chip:not(.is-list)`;
  const truncatedChip = `${ground} > section > div > .manager-chip.is-truncated`;
  assert.deepEqual(
    expectContained.flatMap(({ target }) => /:nth-child\((\d+)\)/.exec(target)?.[1] ?? []),
    Array.from({ length: mounted.length }, (_, index) => String(index + 1)),
    'one containment check per section, in fixture order'
  );
  const hostRoot = ([host, , root]) =>
    `${ground} > section[data-published="${host}"] > div > ${root}`;
  assert.deepEqual(
    expectContained.filter(({ target }) => !target.includes(':nth-child(')),
    [
      ...nested.map((pair) => ({
        container: hostRoot(pair),
        target: `${hostRoot(pair)} [data-nested="${pair[1]}"] > *`,
      })),
      { container: wrappedChip, target: `${wrappedChip} > span` },
      { container: `${ground} > section:nth-child(${mounted.length})`, target: truncatedChip },
      { container: '.window-content', target: ground },
    ],
    'then each nested root inside its host root, the wrapped label inside its chip, the truncated chip inside its own cell, and the ground inside the window'
  );
  assert.deepEqual(
    expectContained
      .slice(mounted.length, mounted.length + nested.length)
      .map(({ target }) => target),
    nested.map((pair) => `${hostRoot(pair)} [data-nested="${pair[1]}"] > *`),
    'the nested entries directly follow the per-section ones'
  );
});
