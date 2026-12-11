/** Strict `MAJOR.MINOR.PATCH`: no prefix, pre-release, build suffix or leading zero. */
const EXPORT_VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Whether `value` is a valid Export Version (`data-models/spec.md` CraftingSystem requirement 38). */
export function isExportVersion(value) {
  return typeof value === 'string' && EXPORT_VERSION_PATTERN.test(value);
}
