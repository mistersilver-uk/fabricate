/**
 * The per-window case factories and the step helpers the case data files build their entries
 * from. Each factory supplies the window, its default geometry and `publish: true`.
 */

import { FABRICATE_THEME_CHOICES, normalizeFabricateTheme } from '../../../src/ui/theme.js';
import { VIEW_LAB_THEME_CODES } from '../viewLabThemeCodes.js';

import {
  CANVAS_BROWSER,
  CANVAS_CONFIG,
  CANVAS_MANAGER,
  DEFAULT_POSITION,
  MANAGER,
  PLAYER,
} from './caseConstants.js';

/** The inventory grid card for one listing key. */
export const CARD = (key) => `.inventory-card[data-inventory-card="${key}"]`;

/**
 * The button inside that card, which is what a selection gesture actually clicks — the card element
 * itself carries no handler.
 */
export const CARD_BUTTON = (key) => `${CARD(key)} .inventory-card-button`;

/** A shift-click step: the one gesture that both enters and extends a bulk selection. */
export const SHIFT_CLICK = (key) => ({ selector: CARD_BUTTON(key), modifiers: ['Shift'] });

/** Case factories. */
export function managerCase(entry) {
  return {
    app: MANAGER,
    position: DEFAULT_POSITION[MANAGER],
    publish: true,
    ...entry,
  };
}

/** Choose an actor in a "Preview as" picker: the Checks rail's by default, or another trigger's. */
export function previewAsActor(actorId, trigger = '[data-checks-preview-actor]') {
  return [{ selector: trigger }, { selector: `[data-popover-option="${actorId}"]` }];
}

/** Choose a value on one of the app's own `<Select>` controls. */
export function chooseSelectOption(trigger, value, host = '') {
  const panel = host ? `${host} > .fabricate-select-popover` : '.fabricate-select-popover';
  return [{ selector: trigger }, { selector: `${panel} [data-popover-option="${value}"]` }];
}

/** Open Gathering settings on one of its tabs: `readiness`, `economy` or `conditions`. */
export function gatheringTab(tab) {
  return [
    'Gathering',
    { selector: '#manager-gathering-nav-settings' },
    { selector: `#manager-gathering-settings-tab-${tab}` },
  ];
}

/**
 * Open the gathering task library; with `stamina`, first switch the stamina economy on with a
 * 12-point pool.
 */
export function taskLibrary({ stamina = false } = {}) {
  const opening = stamina
    ? [
        ...gatheringTab('economy'),
        { selector: '[data-economy-mode-option="stamina"]' },
        { selector: '[data-economy-stamina-max]', fill: '12' },
      ]
    : ['Gathering'];
  return [...opening, { selector: '#manager-gathering-nav-tasks' }];
}

/** Choose a page size on a pager's segmented control: the segment's label is the pointer target, never the radio. */
export function choosePageSize(value, host = '') {
  return [{ selector: `${host ? `${host} ` : ''}[data-pagination-size-option="${value}"]` }];
}

/** The three canvas-window factories. */
export function canvasCaseFactory(app) {
  return (entry) => ({ app, position: DEFAULT_POSITION[app], publish: true, ...entry });
}

export const browserCase = canvasCaseFactory(CANVAS_BROWSER);
export const configCase = canvasCaseFactory(CANVAS_CONFIG);
export const interactablesManagerCase = canvasCaseFactory(CANVAS_MANAGER);

/**
 * @param {object} entry Case fields.
 * @returns {object} A complete case.
 */
export function playerCase(entry) {
  return {
    app: PLAYER,
    position: DEFAULT_POSITION[PLAYER],
    publish: true,
    ...entry,
  };
}

export function responsiveLayout(containerSelector, gridSelector) {
  return { containerSelector, gridSelector, maxContentBoxInlineSize: 960 };
}

/**
 * A case list with each case's `themeVariants` expanded after it: the same case under
 * another Fabricate palette, id-suffixed with the palette and keyed to its base by `baseCaseId`.
 * An unknown palette throws, so a variant cannot silently render the default one.
 */
export function withThemeVariants(cases) {
  return cases.flatMap((viewCase) => [
    viewCase,
    ...(viewCase.themeVariants ?? []).map((theme) => themeVariant(viewCase, theme)),
  ]);
}

function themeVariant({ themeVariants, ...base }, theme) {
  if (normalizeFabricateTheme(theme) !== theme) {
    throw Object.assign(
      new Error(`view lab case "${base.id}": unknown Fabricate theme "${theme}"`),
      { code: VIEW_LAB_THEME_CODES.THEME_UNKNOWN }
    );
  }
  return {
    ...base,
    id: `${base.id}-${theme}`,
    label: `${base.label}, ${FABRICATE_THEME_CHOICES[theme]} palette`,
    theme,
    baseCaseId: base.id,
    // The smoke photographs no palette but the default on these screens.
    reaches: 'beyond',
    smokeLabels: [],
  };
}
