/** Stable identities for the Tool Studio refusals, so a caller or a test tells one from another without matching prose. A leaf: it imports nothing. */
export const TOOL_STUDIO_REFUSAL_CODES = Object.freeze({
  MUTATION_NOT_SINGLE: 'MUTATION_NOT_SINGLE',
  HORIZONTAL_SCROLL_LEAKED: 'HORIZONTAL_SCROLL_LEAKED',
  CONTAINMENT_ESCAPED: 'CONTAINMENT_ESCAPED',
  TABS_NOT_MEASURABLE: 'TABS_NOT_MEASURABLE',
  TABS_SCROLLABLE: 'TABS_SCROLLABLE',
  ENABLED_STATE_UNSETTLED: 'ENABLED_STATE_UNSETTLED',
  SECTION_STATE_AMBIGUOUS: 'SECTION_STATE_AMBIGUOUS',
  FOOTER_MOVED_ON_LIST_SCROLL: 'FOOTER_MOVED_ON_LIST_SCROLL',
  PAGINATION_SELECTION_ID_MISSING: 'PAGINATION_SELECTION_ID_MISSING',
  PREREQUISITE_ORDER_DRIFTED: 'PREREQUISITE_ORDER_DRIFTED',
  REPLACEMENT_SELECTION_NOT_APPLIED: 'REPLACEMENT_SELECTION_NOT_APPLIED',
  RECIPE_TOOL_POLICY_CONTROLS_EXPOSED: 'RECIPE_TOOL_POLICY_CONTROLS_EXPOSED',
});

/** The refusal for a Tool enabled state that never settled to `expected`, keeping its `cause`. */
export function enabledStateUnsettled(expected, observed, cause) {
  return Object.assign(
    new Error(`Tool enabled state did not settle to ${expected}: ${JSON.stringify(observed)}`, {
      cause,
    }),
    { code: TOOL_STUDIO_REFUSAL_CODES.ENABLED_STATE_UNSETTLED }
  );
}
