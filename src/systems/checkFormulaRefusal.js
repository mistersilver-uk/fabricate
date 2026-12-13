/** Stable `code`s on the refusals a crafting check returns when its roll formula is unusable. */
export const CHECK_REFUSAL_CODES = Object.freeze({
  FORMULA_REQUIRED: 'CRAFTING_CHECK_FORMULA_REQUIRED',
});

/** The misconfigured-check refusal: no roll happened; `message` names the mode lacking one. */
export const misconfiguredCheckRefusal = (message) => ({
  success: false,
  misconfigured: true,
  code: CHECK_REFUSAL_CODES.FORMULA_REQUIRED,
  outcome: null,
  value: null,
  data: {},
  message,
});
