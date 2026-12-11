/** Locale-free string ordering, so a sorted publication never depends on the host locale. */

/** An `Array#sort` comparator that orders strings by UTF-16 code unit. */
export function compareStrings(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
