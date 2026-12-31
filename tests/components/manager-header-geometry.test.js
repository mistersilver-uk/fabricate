/*
 * The Manager page header's four geometry contracts, measured in a real engine.
 *  0. `PageHeader` draws its library specimen: the trail row, the 22px
 *     title, the 12px/1.6 subtitle and 38px actions at the top of the title block.
 *  1. The `Unsaved` chip takes the geometry of the buttons it sits beside in full: height,
 *     corner, type size and inline padding. A chip matching only one of the four reads as a
 *     further control drawn wrong.
 *  2. A long identity subtitle or title truncates on one line, so the action cluster never wraps,
 *     except the recipe editor's subline, which wraps without moving the actions.
 *  3. The Premium advert gives way first: it compacts, then goes, so the heading keeps 320px and
 *     `Add from catalogue` stays on screen and on one row at every manager width.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { before } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { scopedComponentCss, withScopeHash } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const foundryCss = readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8');
const fabricateCss = readStylesheet();

const SCOPED_COMPONENTS = [
  'src/ui/svelte/components/Chip.svelte',
  'src/ui/svelte/components/Medallion.svelte',
  // NOT `Button.svelte`: it emits no scoped CSS at all. Every declaration a header
  // button renders with lives in `styles/fabricate.css`, which is exactly why its height and
  // the chip's are decided in two different places and by two different layers.
].map((componentPath) => scopedComponentCss(resolve(repoRoot, componentPath)));

/**
 * Stamp every class a component's own CSS scopes onto the fixture.
 *
 * @param {string} fixture
 * @param {{css: string, hashClass: string}} component
 * @returns {string}
 */
function stampScopedClasses(fixture, { css, hashClass }) {
  const subjects = new RegExp(String.raw`\.([\w-]+)\.` + hashClass + String.raw`\b`, 'g');
  const descendants = new RegExp(
    String.raw`\.([\w-]+):where\(\.` + hashClass + String.raw`\)`,
    'g'
  );
  const classes = new Set(
    [...css.matchAll(subjects), ...css.matchAll(descendants)].map((match) => match[1])
  );
  return [...classes].reduce(
    (markup, className) => withScopeHash(markup, className, hashClass),
    fixture
  );
}

/** A real faction description out of the maintainer's world, which is what wrapped the row. */
const LONG_SUBTITLE =
  "The setting's most institutionalised arcane power, cloistered in Nimithern above the Ague " +
  'Shards. Knowledge is property and legitimacy is a function of control. Currently sliding ' +
  'towards schism and purge.';

/**
 * The identity header as the root renders it for a companion drill-down.
 *
 * @param {string} subtitle
 * @param {string} [title]
 * @returns {string}
 */
function header(
  subtitle,
  title = 'Nimithernian Institute for the Arcane',
  sublineHook = 'data-downtime-chrome-subline'
) {
  return `
<header class="fabricate-page-header manager-header">
  <nav class="manager-breadcrumbs"><span>World</span></nav>
  <div class="manager-heading">
    <div class="manager-recipe-edit-heading" data-downtime-chrome-heading>
      <span class="fab-medallion" style="width:44px;height:44px"></span>
      <div class="manager-recipe-edit-heading-copy">
        <h1 class="manager-title">${title}</h1>
        <p class="manager-subtitle" ${sublineHook}>${subtitle}</p>
      </div>
    </div>
  </div>
  <div class="manager-header-actions" role="group" aria-label="Actions">
    <span class="manager-chip is-warning is-header" data-downtime-chrome-status>Unsaved</span>
    <button type="button" class="fabricate-button is-size-38 is-ghost" data-action="back">
      <i class="fas fa-arrow-left"></i><span>All factions</span>
    </button>
    <button type="button" class="fabricate-button is-size-38 is-danger" data-action="delete">
      <i class="fas fa-trash"></i><span>Delete faction</span>
    </button>
    <button type="button" class="fabricate-button is-size-38 is-primary" data-action="save">
      <i class="fas fa-floppy-disk"></i><span>Save faction</span>
    </button>
  </div>
</header>`;
}

/**
 * One composed page at the Manager's real shell width.
 *
 * @param {string} subtitle
 * @returns {string}
 */
function pageFor(subtitle, title, sublineHook) {
  return pageAround(header(subtitle, title, sublineHook));
}

/**
 * @param {string} markup the Manager's content, composed inside its real shell
 * @param {{width?: number, extraCss?: string, view?: string}} [shell] the manager's width, any
 *   further component CSS the markup carries already scoped, and its `data-manager-view`
 * @returns {string}
 */
function pageAround(markup, { width = 1040, extraCss = '', view = '' } = {}) {
  const viewAttribute = view ? ` data-manager-view="${view}"` : '';
  const fixture = SCOPED_COMPONENTS.reduce(
    stampScopedClasses,
    `<div class="application theme-dark">
      <section class="window-content">
        <div class="fabricate fabricate-manager" data-fabricate-theme="dark"${viewAttribute} style="width:${width}px">
          ${markup}
        </div>
      </section>
    </div>`
  );
  const scopedCss = [...SCOPED_COMPONENTS.map((component) => component.css), extraCss].join('\n');
  return `<!doctype html><html><head><meta charset="utf-8">
    <style>${foundryCss}</style>
    <style>@layer modules {${fabricateCss}}</style>
    <style>${scopedCss}</style>
    <style>:root{--font-primary:Arial,sans-serif}</style></head>
    <body class="game">${fixture}</body></html>`;
}

/**
 * Measure one composed header.
 *
 * @param {string} subtitle
 * @param {{title?: string, sublineHook?: string}} [heading] the title, and the subline's hook
 * @returns {Promise<object>}
 */
async function measure(subtitle, { title, sublineHook } = {}) {
  const browser = await borrowBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(pageFor(subtitle, title, sublineHook), { waitUntil: 'load' });
    return await page.evaluate(() => {
      const round = (element) => Math.round(element.getBoundingClientRect().height);
      const chip = document.querySelector('.manager-chip');
      const buttons = [...document.querySelectorAll('.manager-header-actions .fabricate-button')];
      const subline = document.querySelector('.manager-subtitle');
      const style = getComputedStyle(subline);
      return {
        // THE TOPS ARE WHAT SAY WHETHER THE CLUSTER WRAPPED. Every action on one line shares
        // a top; a wrapped `Save` sits below its siblings, which is the defect exactly.
        actionTops: [chip, ...buttons].map((element) =>
          Math.round(element.getBoundingClientRect().top)
        ),
        sublineHeight: round(subline),
        sublineLine: Number.parseFloat(style.lineHeight) || 0,
        sublineOverflows: subline.scrollWidth > subline.clientWidth,
        sublineWidth: Math.round(subline.getBoundingClientRect().width),
        // 1ch OF THE SUBTITLE'S OWN FONT.
        sublineCh: (() => {
          const ruler = document.createElement('span');
          ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
          ruler.style.font = style.font;
          ruler.textContent = '0'.repeat(100);
          subline.parentElement.append(ruler);
          const width = ruler.getBoundingClientRect().width / 100;
          ruler.remove();
          return width;
        })(),
        headerWidth: Math.round(document.querySelector('.manager-header').clientWidth),
        headingWidth: Math.round(
          document.querySelector('.manager-heading').getBoundingClientRect().width
        ),
        actionsWidth: Math.round(
          document.querySelector('.manager-header-actions').getBoundingClientRect().width
        ),
      };
    });
  } finally {
    await browser.close();
  }
}

/**
 * The two shipped clusters that stand a state chip beside buttons: the page header's at 38 (its
 * `header` density) and an edit card's at 34 (`action`). `is-primary` widens its
 * own inline padding, so only the ghost composition compares that figure.
 */
const CHIP_CLUSTERS = [
  {
    name: 'the page header beside a ghost button',
    density: 'is-header',
    height: 38,
    compared: ['height', 'radius', 'fontSize', 'paddingLeft', 'paddingRight'],
    markup: (chipClass) => `
<header class="fabricate-page-header manager-header">
  <div class="manager-header-actions" role="group" aria-label="Actions">
    <span class="${chipClass}" title="Unsaved">Unsaved</span>
    <button type="button" class="fabricate-button is-size-38 is-ghost">
      <i class="fas fa-arrow-left"></i><span>Back</span>
    </button>
  </div>
</header>`,
  },
  {
    name: 'an edit card heading beside a primary button',
    density: 'is-action',
    height: 34,
    compared: ['height', 'radius', 'fontSize'],
    markup: (chipClass) => `
<section class="manager-edit-card">
  <div class="manager-edit-card-heading">
    <h3 class="manager-card-title">Identity</h3>
    <div class="manager-action-group">
      <span class="${chipClass}" title="Unsaved">Unsaved</span>
      <button type="submit" class="fabricate-button is-primary">
        <i class="fas fa-save"></i><span>Save details</span>
      </button>
    </div>
  </div>
</section>`,
  },
];

const CHIP_FACES = [
  { name: 'plain', chipClass: (density) => `manager-chip is-warning ${density}` },
  { name: 'truncated', chipClass: (density) => `manager-chip is-warning is-truncated ${density}` },
];

/**
 * @param {string} markup one composed cluster
 * @returns {Promise<{chip: object, button: object}>} the computed geometry of the chip and button
 */
async function measureCluster(markup) {
  const browser = await borrowBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(pageAround(markup), { waitUntil: 'load' });
    return await page.evaluate(() => {
      const geometry = (element) => {
        const style = getComputedStyle(element);
        return {
          height: Math.round(element.getBoundingClientRect().height),
          radius: Number.parseFloat(style.borderTopLeftRadius) || 0,
          fontSize: Number.parseFloat(style.fontSize) || 0,
          paddingLeft: Number.parseFloat(style.paddingLeft) || 0,
          paddingRight: Number.parseFloat(style.paddingRight) || 0,
        };
      };
      return {
        chip: geometry(document.querySelector('.manager-chip')),
        button: geometry(document.querySelector('.fabricate-button')),
      };
    });
  } finally {
    await browser.close();
  }
}

for (const cluster of CHIP_CLUSTERS) {
  for (const face of CHIP_FACES) {
    test(`a ${face.name} action chip takes the button's geometry in ${cluster.name}`, async () => {
      const { chip, button } = await measureCluster(
        cluster.markup(face.chipClass(cluster.density))
      );

      // A button the sheet failed to style would compare equal to a chip that also lost its rule.
      assert.equal(
        button.height,
        cluster.height,
        `the cluster's buttons stand at ${cluster.height}`
      );
      assert.ok(button.radius > 0, 'the button computed no corner radius to compare against');
      assert.ok(button.fontSize > 0, 'the button computed no font size to compare against');
      for (const property of cluster.compared) {
        assert.equal(
          chip[property],
          button[property],
          `the chip's ${property} is ${chip[property]} beside a button at ${button[property]}`
        );
      }
    });
  }
}

test('a long identity subtitle truncates rather than wrapping the action cluster', async () => {
  // THE DEFECT, IN THE ORDER IT HAPPENS. The subtitle wraps.
  const measured = await measure(LONG_SUBTITLE);

  // ONE LINE. Asserted against the computed line height rather than a pixel figure.
  assert.ok(measured.sublineLine > 0, 'the subtitle has no computed line height to measure');
  assert.ok(
    measured.sublineHeight <= Math.ceil(measured.sublineLine) + 1,
    `the subtitle wrapped to ${measured.sublineHeight}px against a ${measured.sublineLine}px line`
  );

  // AND IT IS REALLY BEING CLIPPED.
  assert.equal(measured.sublineOverflows, true, 'the fixture subtitle is not long enough to clip');

  // AND IT IS WIDTH-LIMITED to half the header, not merely clipped at whatever the row left over.
  assert.ok(
    measured.sublineWidth <= measured.headerWidth / 2 + 1,
    `the subtitle runs ${measured.sublineWidth}px in a ${measured.headerWidth}px header`
  );

  // AND NOTHING WRAPPED. Every action shares a top.
  const tops = new Set(measured.actionTops);
  assert.equal(
    tops.size,
    1,
    `the action cluster wrapped onto ${tops.size} rows: header ${measured.headerWidth}px = heading ${measured.headingWidth}px + actions ${measured.actionsWidth}px`
  );
});

test('the recipe editor’s subline is one clipped line, and the action cluster stays on one row', async () => {
  const measured = await measure(LONG_SUBTITLE, { sublineHook: 'data-recipe-edit-subline' });
  assert.ok(
    measured.sublineHeight <= Math.ceil(measured.sublineLine) + 1,
    `the subline wrapped to ${measured.sublineHeight}px`
  );
  assert.equal(measured.sublineOverflows, true, 'the long subline is clipped, not wrapped');
  assert.equal(new Set(measured.actionTops).size, 1, 'the action cluster stays on one row');
});

test('a long identity TITLE does not wrap the action cluster either', () =>
  measure('Training · 8 days total', {
    title:
      'The Most Serene and Ancient Nimithernian Institute for the Study of the Arcane Arts and Allied Disciplines',
  }).then((measured) => {
    // **A SEPARATE CASE, AND IT HAD TO BE.** The subtitle clamp above fixes the reported defect
    // on its own -- driven mutation proved that the header's two `flex` rules changed nothing
    // for it -- and they are not therefore redundant: they are what a long TITLE needs.
    const tops = new Set(measured.actionTops);
    assert.equal(
      tops.size,
      1,
      `the action cluster wrapped onto ${tops.size} rows: header ${measured.headerWidth}px = heading ${measured.headingWidth}px + actions ${measured.actionsWidth}px`
    );
  }));

// ── The Premium crafting-icons advert ──────────────────────────────────────────────────────────

const PREMIUM_AD = 'src/ui/svelte/apps/manager/ManagerPremiumIconsAd.svelte';
const premiumAdCss = scopedComponentCss(resolve(repoRoot, PREMIUM_AD));
const premiumAdHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-premium-ad-geometry-',
  rawModules: ['src/ui/svelte/apps/manager/premiumLinks.js', 'src/ui/svelte/util/appLocalizer.js'],
  compiledModules: [
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    PREMIUM_AD,
  ],
  componentPath: PREMIUM_AD,
});

/** The component's own markup, with the shipped copy and with each string about 40% longer. */
const premiumAdMarkup = {};
before(async () => {
  try {
    await premiumAdHarness.setup();
    const host = await premiumAdHarness.mount({ text: (key, fallback) => fallback });
    premiumAdMarkup.shipped = host.innerHTML;
    const stretch = (key, text) => `${text} ${text.slice(0, text.length * 0.4)}`;
    premiumAdMarkup.longer = (await premiumAdHarness.mount({ text: stretch })).innerHTML;
  } finally {
    premiumAdHarness.teardown();
  }
});

/** Component Rules' header: the longest title a GM can give a system, the advert, the action. */
const advertHeader = (markup) => `
<header class="fabricate-page-header manager-header">
  <nav class="manager-breadcrumbs"><span>Crafting Systems</span></nav>
  <div class="manager-heading">
    <h1 class="manager-title">The Most Serene and Ancient Nimithernian Institute Component Rules</h1>
    <p class="manager-subtitle">${LONG_SUBTITLE}</p>
  </div>
  <div class="manager-header-actions" role="group" aria-label="Component actions">
    ${markup}
    <button type="button" class="fabricate-button is-primary is-size-38" data-component-add-from-catalogue>
      <i class="fas fa-plus"></i><span>Add from catalogue</span>
    </button>
  </div>
</header>`;

/** The header at one manager width: what the advert shows, and what it left the rest. */
async function measureAdvert(width, copy) {
  const browser = await borrowBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 800 } });
    const header = advertHeader(premiumAdMarkup[copy]);
    const html = pageAround(header, { width, extraCss: premiumAdCss.css });
    await page.setContent(html, { waitUntil: 'load' });
    return await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const shown = (element) => element.getBoundingClientRect().width > 0;
      const part = (name) => document.querySelector(`.manager-premium-icons-ad-${name}`);
      const isCut = (name) => part(name).scrollWidth > part(name).clientWidth + 1;
      const [title, badge] = ['title', 'badge'].map((name) => part(name).getBoundingClientRect());
      const add = document.querySelector('[data-component-add-from-catalogue]');
      const group = box('.manager-header-actions');
      const header = document.querySelector('.manager-header');
      const inner =
        header.getBoundingClientRect().right -
        Number.parseFloat(getComputedStyle(header).paddingRight);
      return {
        cut: ['title', 'subline'].filter(isCut),
        face: {
          advert: shown(document.querySelector('[data-premium-icons-ad]')),
          icons: [...document.querySelectorAll('.manager-premium-icons-ad-icon')].filter(shown)
            .length,
          subline: shown(part('subline')),
          stacked: badge.width > 0 && badge.top >= title.bottom,
        },
        heading: Math.round(box('.manager-heading').width),
        // One row: the group is no taller than its tallest child.
        groupHeight: Math.round(group.height),
        tallest: Math.round(
          Math.max(
            ...[...document.querySelector('.manager-header-actions').children].map(
              (child) => child.getBoundingClientRect().height
            )
          )
        ),
        addHeight: Math.round(add.getBoundingClientRect().height),
        addRight: Math.round(add.getBoundingClientRect().right),
        headerRight: Math.round(inner),
      };
    });
  } finally {
    await browser.close();
  }
}

/** The widths either side of each threshold, plus the window's declared width and the extremes. */
const ADVERT_WIDTHS = Object.freeze([
  { width: 1440, face: 'full' },
  { width: 1321, face: 'full' },
  { width: 1320, face: 'compact' },
  { width: 1280, face: 'compact' },
  { width: 1121, face: 'compact' },
  { width: 1100, face: 'compact' },
  { width: 961, face: 'compact' },
  { width: 960, face: 'hidden' },
  { width: 900, face: 'hidden' },
  { width: 680, face: 'hidden' },
]);

const FACES = Object.freeze({
  full: { advert: true, icons: 6, subline: true, stacked: false },
  compact: { advert: true, icons: 3, subline: false, stacked: true },
  hidden: { advert: false, icons: 0, subline: false, stacked: false },
});

test('the markup the advert geometry is measured on is the component’s own', () => {
  const { shipped } = premiumAdMarkup;
  assert.ok(shipped.includes('data-premium-icons-ad'), 'the advert rendered nothing');
  assert.ok(
    shipped.includes(premiumAdCss.hashClass),
    'the rendered advert and the measured CSS disagree on the scope hash'
  );
});

const ADVERT_CASES = ADVERT_WIDTHS.flatMap((at) =>
  ['shipped', 'longer'].map((copy) => ({ ...at, copy }))
);

for (const { width, face, copy } of ADVERT_CASES) {
  test(`at ${width}px the Premium advert with ${copy} copy is ${face} and Add from catalogue keeps its row`, async () => {
    const measured = await measureAdvert(width, copy);
    assert.deepEqual(measured.face, FACES[face], `the advert's face at ${width}px`);
    if (copy === 'shipped') assert.deepEqual(measured.cut, [], 'the shipped copy is cut short');
    assert.ok(measured.heading >= 320, `the heading kept ${measured.heading}px at ${width}px`);
    assert.equal(measured.groupHeight, measured.tallest, `the action group wrapped at ${width}px`);
    assert.equal(measured.addHeight, 38, `Add from catalogue wrapped its label at ${width}px`);
    const overrun = measured.addRight - measured.headerRight;
    assert.ok(overrun <= 0, `Add from catalogue ran ${overrun}px off the header`);
  });
}

// ── The specimen's frame ───────────────────────────────────────────────────────────────────────

const PAGE_HEADER = 'src/ui/svelte/components/PageHeader.svelte';
const pageHeaderHarness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-page-header-geometry-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: ['src/ui/svelte/components/Kicker.svelte', PAGE_HEADER],
  componentPath: PAGE_HEADER,
});

/** The classes `Button size="38"` writes, which every header action file passes. */
const HEADER_BUTTON = 'fabricate-button is-size-38';

/** Each caller that renders `PageHeader`, with the route its own CSS is scoped under. */
const SPECIMEN_CALLERS = Object.freeze([
  { name: 'the manager header', class: 'manager-header' },
  {
    name: 'the Tool library header',
    class: 'manager-header manager-tools-context-header',
    view: 'tools',
  },
  { name: 'the Tool editor header', class: 'manager-tool-edit-header', view: 'tool-edit' },
]);

/** The heading block each caller fills: the plain title and subtitle, or an identity snippet. */
const SPECIMEN_HEADINGS = Object.freeze([
  { name: 'title and subtitle', props: { title: 'Frontier Outpost', subtitle: LONG_SUBTITLE } },
  {
    name: 'the recipe editor identity',
    props: {
      identity: createRawSnippet(() => ({
        render: () =>
          `<div class="manager-recipe-edit-heading"><span class="fab-medallion" style="width:38px;height:38px"></span>` +
          `<div class="manager-recipe-edit-heading-copy"><h1 class="manager-title">Frontier Outpost</h1>` +
          `<p class="manager-subtitle">${LONG_SUBTITLE}</p></div></div>`,
      })),
    },
  },
  {
    name: 'the Tool editor identity',
    props: {
      identity: createRawSnippet(() => ({
        render: () =>
          `<div class="manager-tool-edit-identity"><img alt="">` +
          `<div class="manager-tool-edit-identity-copy"><h2 class="manager-title">Frontier Outpost</h2>` +
          `<p class="manager-subtitle">${LONG_SUBTITLE}</p></div></div>`,
      })),
    },
  },
]);

/** `PageHeader`'s own markup for one caller and heading, with a middle crumb that is no button. */
async function renderSpecimen(caller, heading) {
  try {
    await pageHeaderHarness.setup();
    const host = await pageHeaderHarness.mount({
      class: caller.class,
      breadcrumbs: [
        { label: 'World', onSelect: () => {} },
        { label: 'Economy' },
        { label: 'Frontier Outpost' },
      ],
      ...heading.props,
      actions: createRawSnippet(() => ({
        render: () =>
          `<div class="manager-header-actions" role="group" aria-label="Actions">` +
          `<button type="button" class="${HEADER_BUTTON} is-ghost"><span>All templates</span></button>` +
          `<button type="button" class="${HEADER_BUTTON} is-primary"><span>Save</span></button></div>`,
      })),
    });
    return host.innerHTML;
  } finally {
    pageHeaderHarness.teardown();
  }
}

/** The inks the specimen names, resolved through probes rather than restated as colours. */
const INKS = Object.freeze({
  muted: '--fab-text-muted',
  secondary: '--fab-text-secondary',
  border: '--fab-border',
});

/** Every figure the specimen draws, read off the rendered header at one manager width. */
async function measureSpecimen(specimenMarkup, { view = '', width = 1040 } = {}) {
  const browser = await borrowBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const probes = Object.entries(INKS)
      .map(([ink, token]) => `<span data-ink="${ink}" style="color:var(${token})"></span>`)
      .join('');
    await page.setContent(pageAround(specimenMarkup + probes, { view, width }), {
      waitUntil: 'load',
    });
    return await page.evaluate(() => {
      const one = (selector) => document.querySelector(selector);
      const style = (selector) => getComputedStyle(one(selector));
      const box = (selector) => one(selector).getBoundingClientRect();
      const px = (value) => Number.parseFloat(value);
      const header = style('header.fabricate-page-header');
      const subtitle = one('.manager-subtitle');
      const ruler = document.createElement('span');
      ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
      ruler.style.font = getComputedStyle(subtitle).font;
      ruler.textContent = '0'.repeat(100);
      subtitle.parentElement.append(ruler);
      const ch = ruler.getBoundingClientRect().width / 100;
      ruler.remove();
      return {
        padding: ['Top', 'Right', 'Bottom', 'Left'].map((side) => px(header[`padding${side}`])),
        rule: [px(header.borderTopWidth), px(header.borderBottomWidth)],
        ruleColor: header.borderBottomColor,
        columnGap: px(header.columnGap),
        trailFirst: one('header').firstElementChild === one('.manager-breadcrumbs'),
        trail: {
          size: px(style('.manager-breadcrumbs').fontSize),
          weight: style('.manager-breadcrumbs').fontWeight,
          ink: style('.manager-breadcrumbs button').color,
          middle: style('.manager-breadcrumbs span:not([aria-current])').color,
          leaf: style('.manager-breadcrumbs [aria-current="page"]').color,
          chevron: px(style('.manager-breadcrumbs > i').fontSize),
          gap: px(style('.manager-breadcrumbs').columnGap),
          below: Math.round(box('.manager-heading').top - box('.manager-breadcrumbs').bottom),
        },
        ink: Object.fromEntries(
          [...document.querySelectorAll('[data-ink]')].map((probe) => [
            probe.dataset.ink,
            getComputedStyle(probe).color,
          ])
        ),
        title: px(style('.manager-title').fontSize),
        subtitle: {
          size: px(style('.manager-subtitle').fontSize),
          line: px(style('.manager-subtitle').lineHeight),
          above: px(style('.manager-subtitle').marginTop),
        },
        subtitleWidth: subtitle.getBoundingClientRect().width,
        headerWidth: box('header.fabricate-page-header').width,
        ch,
        actions: [...document.querySelectorAll('.manager-header-actions .fabricate-button')].map(
          (button) => Math.round(button.getBoundingClientRect().height)
        ),
        actionsTop: Math.round(box('.manager-header-actions').top),
        headingTop: Math.round(box('.manager-heading').top),
        headingBottom: Math.round(box('.manager-heading').bottom),
      };
    });
  } finally {
    await browser.close();
  }
}

for (const caller of SPECIMEN_CALLERS) {
  for (const heading of SPECIMEN_HEADINGS) {
    test(`${caller.name} draws the specimen with ${heading.name}`, async () => {
      const specimenMarkup = await renderSpecimen(caller, heading);
      assert.ok(specimenMarkup.includes('fabricate-page-header'), 'the header rendered nothing');
      const measured = await measureSpecimen(specimenMarkup, caller);

      assert.deepEqual(measured.padding, [16, 16, 16, 16], 'the frame pads 16 on every side');
      assert.deepEqual(measured.rule, [0, 1], 'bordered by its 1px bottom rule');
      assert.equal(measured.ruleColor, measured.ink.border, 'the rule takes the border ink');
      assert.equal(measured.columnGap, 16, 'the heading and the actions sit 16 apart');

      assert.equal(measured.trailFirst, true, 'the trail is the header’s first row');
      assert.equal(measured.trail.size, 12, 'the trail reads at 12px, not the specimen’s 10.5');
      assert.equal(measured.trail.weight, '500');
      assert.ok(measured.ink.muted !== measured.ink.secondary, 'the two inks are distinguishable');
      assert.equal(measured.trail.ink, measured.ink.muted, 'a crumb takes the muted ink');
      assert.equal(measured.trail.middle, measured.ink.muted, 'an inert crumb takes it too');
      assert.equal(measured.trail.leaf, measured.ink.secondary, 'the leaf takes the secondary ink');
      assert.equal(measured.trail.chevron, 7, 'the chevron is the specimen’s 7px');
      assert.equal(measured.trail.gap, 8, 'the crumbs sit 8 apart');
      assert.equal(
        measured.trail.below,
        8,
        'the specimen’s 10 under the trail, snapped to the scale'
      );

      assert.equal(measured.title, 22, 'the title is 22px');
      assert.deepEqual(
        measured.subtitle,
        { size: 12, line: 19.2, above: 6 },
        'the subtitle is 12px/1.6'
      );
      assert.ok(
        measured.subtitleWidth <= measured.headerWidth / 2 + 1,
        `the subtitle runs ${Math.round(measured.subtitleWidth)}px in a ${measured.headerWidth}px header`
      );

      assert.deepEqual(measured.actions, [38, 38], 'every header action stands at 38');
      assert.equal(
        measured.actionsTop,
        measured.headingTop,
        'the actions align to the heading’s top'
      );
    });
  }
}

/** Foundry 14.365 `foundry2.css`, @layer elements, "Buttons": the fixed height every button inherits. */
const CORE_BUTTON = `@layer elements {
  a.button, button { display: flex; align-items: center; height: 2em; min-height: 2em;
    padding: 0 0.5rem; border: 1px solid; line-height: normal; }
}`;

/** The trail row's height for one trail, rendered by `PageHeader` itself. */
async function trailHeight(breadcrumbs) {
  try {
    await pageHeaderHarness.setup();
    const host = await pageHeaderHarness.mount({
      class: 'manager-header',
      breadcrumbs,
      title: 'T',
    });
    const browser = await borrowBrowser();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.setContent(pageAround(host.innerHTML, { extraCss: CORE_BUTTON }), {
        waitUntil: 'load',
      });
      return await page.evaluate(
        () => document.querySelector('.manager-breadcrumbs').getBoundingClientRect().height
      );
    } finally {
      await browser.close();
    }
  } finally {
    pageHeaderHarness.teardown();
  }
}

test('the trail is as tall for a lone current-page span as for a button crumb beside it', async () => {
  // A crumb is a button only where it leaves the screen, so the World root on Parties is a
  // span while every other tab's root is a button. The row must not depend on which it holds.
  const lone = await trailHeight([{ label: 'World' }]);
  const mixed = await trailHeight([{ label: 'World', onSelect: () => {} }, { label: 'Economy' }]);
  assert.equal(lone, mixed, `a span-only trail is ${lone}px, a button trail ${mixed}px`);
});

test('at a 680px manager the actions stack under the heading', async () => {
  const [caller] = SPECIMEN_CALLERS;
  const measured = await measureSpecimen(await renderSpecimen(caller, SPECIMEN_HEADINGS[0]), {
    width: 680,
  });
  assert.ok(
    measured.actionsTop >= measured.headingBottom,
    `the actions start at ${measured.actionsTop}, above the heading's bottom at ${measured.headingBottom}`
  );
});

const CROWDED_TITLE =
  'The Most Serene and Ancient Nimithernian Institute for the Study of the Arcane Arts and Allied Disciplines';
const WIDE_LABEL =
  'Save the faction and return to the whole list of factions in this world '.repeat(2);
const CHIPS = ['warning', 'info'].map(
  (tone, i) =>
    `<span class="manager-chip is-${tone} is-truncated is-header" data-downtime-chrome-status>${['Person', 'Unsaved'][i]}</span>`
);

/** Boxes of the title and of each chip and button of a header crowded with chips, at one width. */
async function measureCrowded(width) {
  const markup = header('Training', CROWDED_TITLE)
    .replace('class="manager-header-actions"', 'class="manager-header-actions is-crowded"')
    .replace(/<span class="manager-chip[^]*?<\/span>/, CHIPS.join(''))
    .replace('<span>Save faction</span>', `<span>${WIDE_LABEL}</span>`);
  const browser = await borrowBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(pageAround(markup, { width }), { waitUntil: 'load' });
    return await page.evaluate(() => {
      const box = (element) => element.getBoundingClientRect().toJSON();
      return {
        header: box(document.querySelector('.manager-header')),
        group: box(document.querySelector('.manager-header-actions')),
        title: box(document.querySelector('.manager-title')),
        actions: [...document.querySelectorAll('.manager-header-actions > *')].map((element) => ({
          ...box(element),
          labelRight: box(element.lastElementChild ?? element).right,
        })),
      };
    });
  } finally {
    await browser.close();
  }
}

const apart = (a, b) =>
  a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;

for (const width of [1040, 560]) {
  test(`two chips and a long title stay readable and uncut at a ${width}px manager`, async () => {
    const { header: page, group, title, actions } = await measureCrowded(width);
    assert.equal(actions.length, 5, 'two chips and three buttons');
    assert.ok(title.width >= 320, `the title keeps 320px, has ${title.width}`);
    for (const [index, action] of actions.entries()) {
      assert.ok(action.left >= group.left - 1 && action.right <= group.right + 1, `${index} cut`);
      assert.ok(action.right <= page.right + 1, `${index} runs past the header`);
      assert.ok(action.labelRight <= action.right + 1, `${index} label spills its box`);
      assert.ok(apart(action, title), `${index} overlaps the title`);
      for (const other of actions.slice(index + 1))
        assert.ok(apart(action, other), `${index} overlaps`);
    }
  });
}
