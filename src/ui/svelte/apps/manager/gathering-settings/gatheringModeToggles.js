/**
 * What the mode rules' two switches read and write. Map failure tiers and Simple's results on
 * failure are one value, the gathering check's `failureResultPolicy`, which Checks › Gathering
 * also sets: the switch is on unless the policy is `never`, so a junk value reads as the
 * `perRecord` it normalizes to. Turning it off writes `never`, and turning it on writes `perRecord`
 * only from `never`, so an `always` set on Checks is kept. Component complications and Events are
 * the rules' `progressiveComplications` and `progressiveEvents`, each off only when it is literally
 * `false`; a `true` write is dropped by the rules' normalizer, so turning one on removes its key.
 */
import {
  normalizeFailureResultPolicy,
  permitsFailureResults,
} from '../../../../../utils/failureResultPolicy.js';

/** Whether the failure switch reads on for this stored policy. */
export const failureResultsOn = (policy) => permitsFailureResults(policy);

/** The policy a press writes: `never` when turned off, else the stored policy unless it is `never`. */
export function failurePolicyAfter(policy, on) {
  if (!on) return 'never';
  const stored = normalizeFailureResultPolicy(policy);
  return stored === 'never' ? 'perRecord' : stored;
}

/** Whether the complications switch reads on for these rules. */
export const complicationsOn = (rules) => rules?.progressiveComplications !== false;

/** The rules patch a press on the complications switch writes. */
export const complicationsPatch = (on) => ({ progressiveComplications: on === true });

/** Whether Progressive's events switch reads on for these rules. */
export const progressiveEventsOn = (rules) => rules?.progressiveEvents !== false;

/** The rules patch a press on the events switch writes. */
export const progressiveEventsPatch = (on) => ({ progressiveEvents: on === true });
