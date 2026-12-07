/**
 * The published `StageBars` on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table, into a bare companion target: the group and its bars
 * named as its group states, an empty `stages`, and its caption drawn from its own stylesheet.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { getCaseById } from '../../scripts/lib/viewLabCases.js';
import { stageBarsFixtureGroups } from '../helpers/labFixtureLiterals.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  settle,
  shippedSeam,
  underSheet,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-stage-bars-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let targets;

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
});

after(() => harness.teardown());

beforeEach(() => {
  reports = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
});

/** `StageBars` mounted with `props` into a bare companion target. */
function mountStages(props) {
  const ui = shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });
  const target = companionTarget(targets);
  return { target, handle: ui.mount('StageBars', { target, props }) };
}

const GROUP_NAME = 'Forging progress';

const groupOf = (target) => target.querySelector('[role="group"]');
const barNames = (target) =>
  [...target.querySelectorAll('[role="progressbar"]')].map((bar) => bar.getAttribute('aria-label'));

describe('the published StageBars under a bare ancestor', () => {
  it('draws a group named by ariaLabel, each bar named by its label, else its name', async () => {
    const [gather, refine] = [
      { name: 'Gather', value: 100 },
      { name: 'Refine', label: 'Refine the ore', value: 40 },
    ];
    const { target, handle } = mountStages({
      stages: [gather, refine, { value: 0 }],
      currentIndex: 1,
      ariaLabel: GROUP_NAME,
      'data-acme-stage': 'forge',
    });
    const group = groupOf(target);
    assert.ok(
      group?.parentElement === target,
      'the group is the root, in place when mount returns'
    );
    assert.equal(group.getAttribute('aria-label'), GROUP_NAME);
    assert.equal(group.dataset.acmeStage, 'forge', 'a rest data attribute lands on the group');
    assert.deepEqual(
      barNames(target),
      [gather.name, refine.label, null],
      'a stage of several with neither label nor name has no name'
    );
    assert.deepEqual(
      [...group.querySelectorAll('[role="progressbar"]')].map((bar) => [
        bar.getAttribute('aria-valuenow'),
        bar.getAttribute('aria-current'),
      ]),
      [
        ['100', null],
        ['40', 'step'],
        ['0', null],
      ]
    );
    assert.deepEqual(
      [...group.querySelectorAll('.fab-stage-bars-caption')].map((caption) => [
        caption.textContent,
        caption.getAttribute('aria-hidden'),
        caption.getAttribute('title'),
      ]),
      [
        [`1 ${gather.name}`, 'true', gather.name],
        [`2 ${refine.name}`, 'true', refine.name],
        ['3 ', 'true', null],
      ],
      'each caption is its position and its name, hidden from assistive technology and titled by its name'
    );
    assert.ok(!group.querySelector('button, a, input, [tabindex]'), 'it draws no control');
    handle.destroy();
    await settle();
    assert.deepEqual(reports, []);
  });

  it("names a lone unnamed bar by the group's name, and draws no bar for an empty stages", async () => {
    const { target, handle } = mountStages({
      stages: [{ value: 30 }],
      ariaLabel: GROUP_NAME,
    });
    const group = groupOf(target);
    assert.deepEqual(barNames(target), [GROUP_NAME]);
    assert.equal(handle.update({ stages: [], ariaLabel: GROUP_NAME }), true);
    await settle();
    assert.ok(groupOf(target) === group, 'the same group, so nothing remounted');
    assert.equal(group.children.length, 0, 'an empty named group');
    assert.equal(group.getAttribute('aria-label'), GROUP_NAME);
    const stages = [
      { name: 'Gather', value: 10 },
      { name: 'Refine', value: 0 },
    ];
    handle.update({ stages, ariaLabel: GROUP_NAME });
    await settle();
    assert.deepEqual(
      barNames(target),
      stages.map(({ name }) => name)
    );
    handle.destroy();
    await settle();
    assert.equal(target.children.length, 0, 'destroy leaves the companion target empty');
    assert.deepEqual(reports, []);
  });

  it('moves the current bar on update and keeps the bar it moved from', async () => {
    const { target, handle } = mountStages({
      stages: [
        { name: 'Gather', value: 10 },
        { name: 'Refine', value: 0 },
        { name: 'Temper', value: 0 },
      ],
      currentIndex: 0,
      ariaLabel: GROUP_NAME,
    });
    const [before] = target.querySelectorAll('[role="progressbar"]');
    const currents = () =>
      [...target.querySelectorAll('[role="progressbar"]')].map((bar) =>
        bar.getAttribute('aria-current')
      );
    assert.deepEqual(currents(), ['step', null, null]);
    assert.equal(
      handle.update({
        stages: [
          { name: 'Gather', value: 10 },
          { name: 'Refine', value: 0 },
          { name: 'Temper', value: 0 },
        ],
        currentIndex: 2,
        ariaLabel: GROUP_NAME,
      }),
      true
    );
    await settle();
    assert.deepEqual(currents(), [null, null, 'step']);
    assert.ok(
      target.querySelector('[role="progressbar"]') === before,
      'the same bar node, so nothing remounted'
    );
    handle.destroy();
    await settle();
    assert.equal(target.children.length, 0);
    assert.deepEqual(reports, []);
  });

  it("writes a stage's valueText as its bar's reading, and an update changes it in place", async () => {
    const forging = (valueText) => ({
      stages: [
        { name: 'Gather', value: 100 },
        { name: 'Refine', valueText, value: 40 },
      ],
      currentIndex: 1,
      ariaLabel: GROUP_NAME,
    });
    const { target, handle } = mountStages(forging('40%, stage 2 of 2'));
    const readings = () =>
      [...target.querySelectorAll('[role="progressbar"]')].map((bar) =>
        bar.getAttribute('aria-valuetext')
      );
    const [, before] = target.querySelectorAll('[role="progressbar"]');
    assert.deepEqual(readings(), [null, '40%, stage 2 of 2'], 'the seam strips no valueText');
    assert.equal(handle.update(forging('45%, stage 2 of 2')), true);
    await settle();
    assert.deepEqual(readings(), [null, '45%, stage 2 of 2']);
    assert.equal(
      target.querySelectorAll('[role="progressbar"]')[1],
      before,
      'the same bar node, so nothing remounted'
    );
    assert.equal(handle.update(forging(undefined)), true);
    await settle();
    assert.deepEqual(readings(), [null, null], 'a dropped valueText leaves the percentage');
    handle.destroy();
    await settle();
    assert.deepEqual(reports, []);
  });

  it('paints a stage whose status is failed danger, and an update clears it in place', async () => {
    const forging = (status) => ({
      stages: [
        { name: 'Gather', value: 100, status },
        { name: 'Refine', value: 40 },
      ],
      currentIndex: 1,
      ariaLabel: GROUP_NAME,
    });
    const { target, handle } = mountStages(forging('failed'));
    const states = () =>
      [...target.querySelectorAll('[data-stage-bars-state]')].map(
        (stage) => stage.dataset.stageBarsState
      );
    assert.deepEqual(states(), ['danger', 'accent'], 'the seam passes a stage its status');
    assert.equal(handle.update(forging('done')), true);
    await settle();
    assert.deepEqual(states(), ['success', 'accent'], 'any other status draws as none');
    handle.destroy();
    await settle();
    assert.deepEqual(reports, []);
  });

  it('draws one caption line in its muted ink from :root[data-fabricate-theme]', async () => {
    await underSheet(
      ':root[data-fabricate-theme] { --fab-text-muted: rgb(7, 8, 9); }',
      async () => {
        const { target, handle } = mountStages({
          stages: [{ name: 'Gather', value: 50 }],
          ariaLabel: GROUP_NAME,
        });
        await settle();
        const caption = getComputedStyle(target.querySelector('.fab-stage-bars-caption'));
        assert.equal(caption.color, 'rgb(7, 8, 9)');
        assert.equal(caption.whiteSpace, 'nowrap');
        assert.equal(
          getComputedStyle(target.querySelector('.fab-stage-bars-number')).fontWeight,
          '500',
          'the position is set in the mono face, which ships no weight above 500'
        );
        handle.destroy();
      }
    );
  });
});

describe('the stage bars View Lab specimen case against the DOM the fixture draws', () => {
  const { expectSelector } = getCaseById('manager-published-stage-bars-specimen');

  /** The fixture's ground, with a section for each group mounted into its last child; `rename` maps each section's key. */
  function drawFixture(rename = (key) => key) {
    const ground = document.createElement('div');
    ground.setAttribute('data-lab-stage-bars-ground', '');
    const mounted = [];
    for (const [key, props] of stageBarsFixtureGroups()) {
      const section = document.createElement('section');
      section.setAttribute('data-lab-stage-bars', rename(key));
      const heading = document.createElement('p');
      const slot = document.createElement('div');
      section.append(heading, slot);
      ground.append(section);
      const ui = shippedSeam({ ...seamParts, report: () => {} });
      mounted.push(ui.mount('StageBars', { target: slot, props }));
    }
    const shell = companionTarget(targets);
    shell.append(ground);
    return { mounted };
  }

  it('matches once each group the fixture mounts is drawn', () => {
    const { mounted } = drawFixture();
    assert.ok(
      document.querySelector(expectSelector),
      'the case waits on a frame the fixture draws'
    );
    for (const handle of mounted) handle.destroy();
  });

  it('matches nothing once a section the selector names is not the one drawn', () => {
    for (const renamed of ['forge', 'brew', 'copy']) {
      const { mounted } = drawFixture((key) => (key === renamed ? `${key}-renamed` : key));
      assert.ok(
        document.querySelector(expectSelector) === null,
        `a section no longer keyed ${renamed} is not found`
      );
      for (const handle of mounted) handle.destroy();
      for (const shell of targets) shell.remove();
      targets.length = 0;
    }
  });

  it('names the stage, label and name the fixture draws', () => {
    const [[, forge], [, brew], [, copy]] = stageBarsFixtureGroups();
    assert.ok(
      expectSelector.includes(`[data-stage-bars-stage="${forge.currentIndex}"]`),
      'the forge group’s current stage'
    );
    assert.ok(
      expectSelector.includes(`[aria-label="${brew.stages[2].label}"]`),
      'the brew group’s third bar'
    );
    assert.ok(
      expectSelector.includes(`[aria-label="${copy.stages[0].name}"]`),
      'the copy group’s lone bar'
    );
  });
});
