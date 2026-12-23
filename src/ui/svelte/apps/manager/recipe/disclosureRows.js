/**
 * What the recipe editor reads and writes for one row's "what players see" setting: which rows
 * carry the controls, the subject each names, and the next draft disclosure for each edit.
 *
 * A draft disclosure is held as typed: the hidden fields are not trimmed here, so a field keeps its
 * text and its focus while the GM types. The stand-in words stay in the draft while the result is
 * shown, so turning the eye back on restores them; the model's normalizer drops them on save.
 */
import { toValue } from '../../../components/pickerRowKinds.js';

export const textOf = (value) => (typeof value === 'string' ? value : '');

/** The component a row names as a subject, or `null` where the row names none. */
export function componentSubject(entry, components) {
  const { kind, id } = toValue(entry);
  if (kind !== 'component' || !id) return null;
  const component = (components ?? []).find((option) => option.id === id);
  return {
    kind: 'component',
    id,
    name: textOf(component?.name),
    sourceText: textOf(component?.description),
    sheetUuid: component?.registeredItemUuid || component?.originItemUuid || '',
  };
}

/** The description a disclosure chooses; a line that chose none of its own reads the component's. */
export const descriptionMode = (disclosure) => disclosure?.description || 'component';

/** Whether a line departs from the default: another description, or an Item sheet to open. */
export const isSet = (disclosure) =>
  descriptionMode(disclosure) !== 'component' || disclosure?.openSheet === true;

/** A disclosure with its blank, false and default members dropped, or `null` where nothing is left; stand-in words alone still count, so a shown result keeps them. */
export function trimmedDisclosure(disclosure) {
  if (!disclosure) return null;
  const { description, text, openSheet, hidden, hiddenName, hiddenHint } = disclosure;
  const next = {
    ...(descriptionMode(disclosure) !== 'component' && { description }),
    ...(description === 'own' && { text: textOf(text) }),
    ...(openSheet === true && { openSheet: true }),
    ...(hidden === true && { hidden: true }),
    ...(textOf(hiddenName) && { hiddenName }),
    ...(textOf(hiddenHint) && { hiddenHint }),
  };
  return Object.keys(next).length > 0 ? next : null;
}

/** `entry` carrying `disclosure`, or without the key where it is the default. */
export function withDisclosure(entry, disclosure) {
  const { disclosure: _held, ...rest } = entry ?? {};
  const next = trimmedDisclosure(disclosure);
  return next ? { ...rest, disclosure: next } : rest;
}

/** `disclosure` hidden until crafted, or shown again with its stand-in words kept for a return. */
export function toggledHidden(disclosure) {
  const { hidden, ...rest } = disclosure ?? {};
  return hidden === true ? rest : { ...rest, hidden: true };
}

/** `disclosure` with the hidden body's `{ label }` or `{ reason }` patch written as typed. */
export function withHiddenText(disclosure, patch) {
  const next = { ...disclosure, hidden: true };
  if ('label' in patch) next.hiddenName = patch.label;
  if ('reason' in patch) next.hiddenHint = patch.reason;
  return next;
}

/**
 * The hidden body `PickerRow` draws for a result `entry`, `{ name, hint, onChange(patch) }`, or
 * `null` where the row is not a named component result hidden until crafted.
 */
export function hiddenResultFor(entry, update) {
  const held = entry?.disclosure;
  const { kind, id } = toValue(entry);
  if (kind !== 'component' || !id || held?.hidden !== true) return null;
  return {
    name: textOf(held.hiddenName),
    hint: textOf(held.hiddenHint),
    onChange: (patch) => update(withDisclosure(entry, withHiddenText(held, patch))),
  };
}

/**
 * The recipe's next `toolDisclosures` with `toolId`'s set to `disclosure`. A map left empty is
 * written as `{}`, which the draft keeps, where a missing key would leave the stored map in force.
 */
export function withToolDisclosure(map, toolId, disclosure) {
  const rest = map && typeof map === 'object' ? { ...map } : {};
  delete rest[toolId];
  const next = trimmedDisclosure(disclosure);
  return next ? { ...rest, [toolId]: next } : rest;
}
