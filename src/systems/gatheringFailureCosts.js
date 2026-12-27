/**
 * The gathering check's failure cost policy as stored: `failureStamina` (`full`, `half` or `none`)
 * and `failureDepletesNode`. An absent or invalid field reads as its default, full stamina and a
 * node spent, and stays absent on write. A leaf, so the manager's On failure tab reads it too.
 */

export const FAILURE_STAMINA_CHOICES = Object.freeze(['full', 'half', 'none']);

/** The stored policy fields that are valid; an absent or invalid one stays absent. */
export function failureCostFields(check) {
  const fields = {};
  if (FAILURE_STAMINA_CHOICES.includes(check?.failureStamina)) {
    fields.failureStamina = check.failureStamina;
  }
  if (typeof check?.failureDepletesNode === 'boolean') {
    fields.failureDepletesNode = check.failureDepletesNode;
  }
  return fields;
}

export function failureStaminaPolicy(check) {
  return failureCostFields(check).failureStamina ?? 'full';
}

/** Only an explicit `false` keeps the node on failure. */
export function failureDepletesNode(check) {
  return failureCostFields(check).failureDepletesNode !== false;
}

/** Stamina a failed attempt gets back from `charged` under `policy`; `half` keeps the larger half. */
export function failureStaminaRefund(charged, policy) {
  const amount = Math.max(0, Math.round(Number(charged) || 0));
  if (policy === 'none') return amount;
  if (policy === 'half') return amount - Math.ceil(amount / 2);
  return 0;
}
