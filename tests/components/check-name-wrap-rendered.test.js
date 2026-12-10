/**
 * A long Check Name, drawn in Chromium on each surface that reads "Rolls the {name}":
 * the Crafting Action editor's Check card note, the Crafting Settings strip's note and the journal
 * card's note. Each wraps inside its box at a narrow width, with no horizontal overflow.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { staticComponentPage } from '../helpers/staticComponentPage.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const COMPONENTS = 'src/ui/svelte/components/';
const CALLOUT = `${COMPONENTS}Callout.svelte`;
const STRIP = `${COMPONENTS}InfoStrip.svelte`;
const CARD = 'src/ui/svelte/apps/journal/iterative/ActionCard.svelte';
const SUPPORT = [
  ...['Kicker', 'Chip', 'ChipFrame', 'Medallion', 'ListRow'].map(
    (name) => `${COMPONENTS}${name}.svelte`
  ),
  // The card's material choice is the app's one select.
  ...SELECT_COMPILED_MODULES,
];

const NAME = 'X'.repeat(60);
const ROLLS = `Rolls the ${NAME}`;

/** Each surface: the component, its props, and the selector of the line naming the check. */
const SURFACES = Object.freeze({
  'action-editor': [
    CALLOUT,
    { tone: 'info', text: `${ROLLS}, set for the whole system in Checks.` },
    '.manager-callout-text',
  ],
  settings: [
    STRIP,
    { ariaLabel: 'Crafting check', note: ROLLS, facts: [{ icon: '', value: '1d20' }] },
    '.fabricate-info-strip-note',
  ],
  journal: [
    CARD,
    {
      card: { actionId: 'hammer', name: 'Hammer', note: 'rolls', noteText: ROLLS, costs: [] },
      state: 'ready',
    },
    '.workpiece-action-note',
  ],
});

describe('a long Check Name, drawn', () => {
  let browser;
  let page;

  before(async () => {
    const hosts = [];
    for (const [name, [component, props]] of Object.entries(SURFACES)) {
      const harness = createMountedComponentHarness({
        repoRoot,
        tmpPrefix: `fabricate-check-name-wrap-${name}-`,
        rawModules: [
          ...FOUNDRY_BRIDGE_RAW_MODULES,
          ...SEARCHABLE_POPOVER_RAW_MODULES,
          'src/ui/svelte/util/appLocalizer.js',
          'src/ui/svelte/util/focusTooltip.svelte.js',
          'src/ui/svelte/util/focusWhenEnabled.js',
        ],
        compiledModules: [...SUPPORT, component],
        componentPath: component,
      });
      await harness.setup();
      try {
        const target = await harness.mount(props);
        hosts.push(`<div data-case="${name}" style="width:240px">${target.innerHTML}</div>`);
      } finally {
        harness.teardown();
      }
    }
    browser = await chromium.launch();
    page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    await page.setContent(staticComponentPage([CALLOUT, STRIP, CARD], hosts), {
      waitUntil: 'load',
    });
  });

  after(async () => {
    await browser?.close();
  });

  for (const [name, surface] of Object.entries(SURFACES)) {
    const selector = surface[2];
    it(`wraps the name inside its line with no horizontal overflow: ${name}`, async () => {
      const drawn = await page.$eval(
        `[data-case="${name}"]`,
        (host, lineSelector) => {
          const line = host.querySelector(lineSelector);
          const box = line.getBoundingClientRect();
          return {
            text: line.textContent,
            overflow: line.scrollWidth - line.clientWidth,
            inside: box.right <= host.getBoundingClientRect().right + 0.5,
            lines: Math.round(box.height / Number.parseFloat(getComputedStyle(line).lineHeight)),
            hostOverflow: host.scrollWidth - host.clientWidth,
          };
        },
        selector
      );
      assert.ok(drawn.text.includes(NAME), 'the whole name is drawn');
      assert.equal(drawn.overflow, 0, 'the line does not overflow');
      assert.equal(drawn.hostOverflow, 0, 'the surface does not overflow');
      assert.ok(drawn.inside, 'the line stays inside the surface');
      assert.ok(drawn.lines > 1, `the name wraps (${drawn.lines} lines)`);
    });
  }
});
