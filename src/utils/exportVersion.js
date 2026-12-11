/** Strict `MAJOR.MINOR.PATCH`: no prefix, pre-release, build suffix or leading zero. */
const EXPORT_VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Whether `value` is a valid Export Version (`data-models/spec.md` CraftingSystem requirement 38). */
export function isExportVersion(value) {
  return typeof value === 'string' && EXPORT_VERSION_PATTERN.test(value);
}

/** Negative, zero or positive as `left` is less than, equal to or greater than `right`. */
export function compareExportVersions(left, right) {
  const leftParts = left.split('.').map(Number);
  const rightParts = right.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = leftParts[index] - rightParts[index];
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

/** The Export Version one patch above `version`. */
export function bumpExportVersionPatch(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return `${major}.${minor}.${patch + 1}`;
}
