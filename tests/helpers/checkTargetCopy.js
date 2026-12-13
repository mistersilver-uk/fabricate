/** The keyed copy of a check card's target line and its source facts, as one localizer renders it. */
import { shippedLocalize } from './checkEvidenceFixtures.js';
import { localized } from './localizedCopy.js';

const C = 'FABRICATE.App.Crafting.Check';
const key = (name, data = null) => localized(`${C}.${name}`, data);

/** `Target {target} · {comparison}`; `comparison` names one of the `Check` comparison keys. */
export const line = (target, comparison = 'StayAtOrUnder') =>
  key('TargetLine', { target, comparison: key(comparison) });
export const base = (value) => key('TargetBase', { value });
export const tools = (value) => key('TargetTools', { value });
export const modifiers = (value) => key('TargetModifiers', { value });
export const source = (actor, expression, value) =>
  key('TargetSource', { actor, expression, value });
/** The card's source line: its facts joined by middots, as the product writes them. */
export const facts = (...parts) => parts.join(' · ');
export const sera = (value) => source('Sera Vane', '@skills.smith.level', value);
export const unresolved = () =>
  localized('FABRICATE.Check.Roll.TargetUnresolved', {
    label: localized('FABRICATE.App.Nav.Crafting'),
  });
export const adjustment = (label, value) => key('TargetAdjustment', { label, value });
export const difficulty = (value) => key('TargetDifficulty', { value });
export const pending = (target, formula) => key('TargetPending', { target, formula });

/** The slot-filled lang/en.json copy, for reading the card against the prompt chip's own words. */
export const english = (name, data = {}) =>
  String(shippedLocalize(name)).replaceAll(/\{(\w+)\}/g, (whole, slot) =>
    Object.hasOwn(data, slot) ? String(data[slot]) : whole
  );
