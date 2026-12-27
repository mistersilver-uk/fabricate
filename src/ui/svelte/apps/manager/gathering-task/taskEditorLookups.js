/**
 * The gathering task editor's record lookups, shared by its tabs and cards: a managed
 * component by id, a legacy drop rule, a drop chance's band word, and a condition option's id,
 * label and icon.
 */
import { dropRateRampKey } from '../../../util/dropRateTier.js';

export function managedItemFor(options, componentId) {
  return (
    (options || []).find((option) => String(option.id || '') === String(componentId || '')) || null
  );
}

/** A drop rule that names a Foundry item by uuid and no component, as rules did before components. */
export function isLegacyDrop(row) {
  return !row?.componentId && String(row?.itemUuid ?? '').trim() !== '';
}

// Each drop-rate ramp key's band word, as a rule's row names its chance.
const BANDS = Object.freeze({
  guaranteed: ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.Guaranteed', 'Guaranteed'],
  common: ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.Common', 'Common'],
  uncommon: ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.Uncommon', 'Uncommon'],
  rare: ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.Rare', 'Rare'],
  'very-rare': ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.VeryRare', 'Very rare'],
  legendary: ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.Legendary', 'Legendary'],
  none: ['FABRICATE.Admin.Manager.Environment.Tasks.DropRows.Band.None', 'None'],
});

/** The band word a drop chance falls in; `text(key, fallback)` is the editor's localizer. */
export function bandName(rate, text) {
  return text(...BANDS[dropRateRampKey(rate)]);
}

export function conditionId(option) {
  return String(option?.id || option || '').trim();
}

export function conditionLabel(option) {
  return String(option?.label || option?.id || option || '').trim();
}

export function conditionIcon(option) {
  return String(option?.icon || 'fas fa-circle').trim();
}
