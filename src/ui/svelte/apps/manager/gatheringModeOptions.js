/**
 * The gathering system modes' labels, keyed for `lang/en.json`. Every surface that names a
 * gathering system mode reads its words here.
 */
const LABEL_KEYS = Object.freeze({
  simple: 'FABRICATE.Admin.Manager.GatheringMode.Simple.Label',
  d100: 'FABRICATE.Admin.Manager.GatheringMode.D100.Label',
  routed: 'FABRICATE.Admin.Manager.GatheringMode.Routed.Label',
  progressive: 'FABRICATE.Admin.Manager.GatheringMode.Progressive.Label',
});

/** The mode's label, or the token itself for a mode with none. */
export function gatheringModeLabel(mode, text) {
  return Object.hasOwn(LABEL_KEYS, mode ?? '') ? text(LABEL_KEYS[mode]) : String(mode ?? '');
}
