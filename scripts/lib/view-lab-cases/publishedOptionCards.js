/**
 * Specimens of the published option cards, each group mounted through the seam by a fixture
 * under `tests/view-lab/fixtures/` as a companion mounts it: the automatic and manual radio
 * groups, and the `multiple` group at its cap.
 */

import { managerCase } from './caseFactories.js';
import { PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

/**
 * The option cards fixture's ground and the group's target, its fieldset and legend, and the
 * Breakable and Immune cards and their radios, by value.
 */
const CARDS_GROUND = '[data-lab-option-cards]';
const CARDS_TARGET = `${CARDS_GROUND} > [data-lab-option-cards-target]`;
const CARDS_FIELDSET = `${CARDS_TARGET} > fieldset`;
const CARDS_LEGEND = `${CARDS_FIELDSET} > legend`;
const optionCard = (value) => `${CARDS_FIELDSET} [data-radio-card-option="${value}"]`;
/** A card selector made relative to `CARDS_GROUND`, for a `:has()` hung off the ground. */
const within = (selector) => `> ${selector.slice(CARDS_GROUND.length + 3)}`;
const optionRadio = (value) => `${optionCard(value)} input[type="radio"]`;
/** The manual group's ground, target and fieldset beneath it, and a card and radio. */
const MANUAL_GROUND = '[data-lab-option-cards-manual]';
const MANUAL_TARGET = `${MANUAL_GROUND} > [data-lab-option-cards-manual-target]`;
const MANUAL_FIELDSET = `${MANUAL_TARGET} > fieldset`;
const manualCard = (value) => `${MANUAL_FIELDSET} [data-radio-card-option="${value}"]`;
const manualRadio = (value) => `${manualCard(value)} input[type="radio"]`;

/** Sized to the fixture's two 420px grounds, each of two rows of cards, one above the other. */
const CARDS_WINDOW = Object.freeze({ width: 540, height: 600 });

/** The multiple group's fieldset, the only one its fixture draws, and a card and its box by value. */
const MULTIPLE_FIELDSET = 'fieldset.fabricate-option-cards';
const multipleCard = (value) => `[data-radio-card-option="${value}"]`;
const multipleBox = (value) => `${multipleCard(value)} input[type="checkbox"]`;
const CHECKED_FOCUSED = 'input[type="checkbox"]:checked:focus-visible';

/** Sized to the fixture's one 420px ground of two rows of cards under its count note. */
const MULTIPLE_WINDOW = Object.freeze({ width: 540, height: 400 });

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-published-option-cards-specimen',
    label:
      'Specimen, mounted through the published seam — one option card group of three cards, Breakable with a hammer chip, an accent Default badge beside its title, the description The check may break it. and the example line A failed check can snap the blade. beneath it, Immune with a lock chip and Limited uses with an hourglass chip, disabled with its reason Coming soon, in two tracks across a 420px column on the --fab-bg-2 ground, its legend When the tool breaks visually hidden, after one step: ArrowRight pressed on the checked Breakable radio, which the platform moved to the next enabled radio, Immune, and checked, so Fabricate called onChange, whose update drew Immune chosen. So the Immune card carries the accent border over its surface-soft ground and its radio the accent keyboard ring, 2px wide with 2px of ground between ring and radio, and Breakable is drawn at rest',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each choice.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-option-cards' },
    steps: [{ selector: optionRadio('breakable'), press: 'ArrowRight' }],
    // The reached card chosen by the companion's own update, its radio checked and keyboard-focused,
    // and the fixture's echo of the value, which only `onChange` writes.
    expectSelector:
      `${CARDS_GROUND}[data-lab-option-cards-chosen="immune"]` +
      `:has(${within(optionCard('immune'))}.is-active input[type="radio"]:checked:focus-visible)` +
      `:has(${within(optionCard('breakable'))} [data-radio-card-badge]:text-is("Default"))` +
      `:has(${within(optionCard('breakable'))} [data-radio-card-example]:text-is("A failed check can snap the blade."))`,
    expectCenterHit: optionCard('immune'),
    expectContained: [
      { container: CARDS_GROUND, target: CARDS_TARGET },
      { container: '.window-content', target: CARDS_GROUND },
    ],
    expectLayout: {
      controls: [
        // The reached radio's ring, the chosen card's border, and the legend held off the screen;
        // the chosen ground is a `::before` no card-level probe reads. The ring's colour is read
        // off the sheet (`published-radio-card-group-census.test.js`), because a probe inside a
        // void `<input>` resolves no `var()`.
        {
          selector: `${optionRadio('immune')}:focus-visible`,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
        {
          selector: optionCard('immune'),
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-accent-border)',
        },
        {
          selector: CARDS_LEGEND,
          styles: 'position: absolute; width: 1px; height: 1px; clip-path: inset(50%)',
        },
      ],
    },
    position: CARDS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `RadioCardGroup.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-option-cards-manual',
    label:
      'Specimen, mounted through the published seam — the same option card group of Breakable, with its accent Default badge and its example line A failed check can snap the blade., Immune and Limited uses, disabled with its reason Coming soon, mounted beneath the first with activation manual, after one step: ArrowRight pressed on its checked Breakable radio, which Fabricate held from the platform and moved focus alone to the next enabled radio, Immune, so nothing was chosen and onChange was not called. So the Immune card stays at rest, its radio unchecked with the accent keyboard ring, 2px wide with 2px of ground between ring and radio, while Breakable keeps the accent border, the surface-soft ground and the 4px radio edge of the choice',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told only of a choice.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-option-cards' },
    steps: [{ selector: manualRadio('breakable'), press: 'ArrowRight' }],
    // Focus on the unchecked Immune radio, Breakable still chosen, and no echo, which only
    // `onChange` writes.
    expectSelector:
      '[data-lab-option-cards-manual]:not([data-lab-option-cards-manual-chosen]) > [data-lab-option-cards-manual-target] > fieldset:has([data-radio-card-option="breakable"].is-active input[type="radio"]:checked) [data-radio-card-option="immune"]:not(.is-active) input[type="radio"]:not(:checked):focus-visible',
    expectCenterHit: manualCard('immune'),
    expectContained: [
      { container: MANUAL_GROUND, target: MANUAL_TARGET },
      { container: '.window-content', target: MANUAL_GROUND },
    ],
    expectLayout: {
      controls: [
        // The reached radio's ring and the chosen radio's 4px edge: two shapes, so focus is told
        // from the choice without colour.
        {
          selector: `${manualRadio('immune')}:focus-visible`,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
        {
          selector: `${manualRadio('breakable')}:checked`,
          styles: 'border-top-style: solid; border-top-width: 4px',
        },
        {
          selector: manualCard('breakable'),
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-accent-border)',
        },
      ],
    },
    position: CARDS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `RadioCardGroup.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-option-cards-multiple',
    label:
      'Specimen, mounted through the published seam — one option card group under multiple with max 2, four cards in two tracks across a 420px column on the --fab-bg-2 ground: Forage with the description Gather what grows nearby., Hunt, Mine, and Fish, disabled with its own reason No water, its legend Activities visually hidden, Forage chosen, after one step: Space pressed on the Hunt box, which the platform checked, so Fabricate called onChange with Forage and Hunt, whose update drew both chosen. So the group is at its cap: Forage and Hunt carry the accent border over the surface-soft ground and their ticked selection boxes, Hunt’s box ringed by the accent keyboard ring, 2px wide with 2px of ground between ring and box, Mine is disabled by the cap and dims its parts with no reason of its own, Fish keeps its own reason, and the note above the cards reads 2 of 2 chosen. Clear one to pick another.',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each pick.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-option-cards-multiple' },
    steps: [{ selector: multipleBox('hunt'), press: 'Space' }],
    // Both picks chosen by the companion's own update, the pressed box keyboard-focused, the
    // capped card disabled, and the count note filled from the template.
    expectSelector:
      `${MULTIPLE_FIELDSET}:has(${multipleCard('hunt')}.is-active ${CHECKED_FOCUSED})` +
      `:has(${multipleCard('mine')}.is-disabled input:disabled)` +
      ` > [data-radio-card-count]:text-is("2 of 2 chosen. Clear one to pick another.")`,
    expectCenterHit: multipleCard('mine'),
    expectContained: [{ container: '.window-content', target: MULTIPLE_FIELDSET }],
    position: MULTIPLE_WINDOW,
    kinds: ['manager', 'specimen'],
    // `RadioCardGroup.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
]);
