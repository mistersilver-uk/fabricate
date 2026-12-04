/**
 * What a Crafting Session row's check reading is: `private`, `none` (no check, or a landed one) or
 * `checked`.
 */
export function sessionCheckKind(reading) {
  if (reading?.private) return 'private';
  return reading?.outcome == null ? 'none' : 'checked';
}
