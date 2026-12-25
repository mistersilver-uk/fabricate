<!-- Svelte 5 runes mode -->
<!--
  The FAILURE-RESULT POLICY card — the On-failure section's first control on all three activity
  routes. It answers exactly ONE question and the copy keeps it there: may a FAILED check produce
  a result at all. What a failed attempt COSTS is the consumption axis, beside this card.

  The `perRecord` label is PER-ACTIVITY, the nouns arriving as props. THE INERT NOTE states WHY
  the policy has no reach in `routedByIngredients`, `progressive` or a gathering d100 task,
  rather than rendering a control that quietly does nothing — and the control stays ENABLED
  there, disabling it destroying the distinction between "this system forbids failure results"
  and "this mode cannot express them" for a value persisted per ACTIVITY.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Callout from '../../../components/Callout.svelte';
  import RadioCardGroup from '../../../components/RadioCardGroup.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { latestRequestHold } from '../../../util/latestRequestHold.js';
  import InspectorCard from '../../../components/InspectorCard.svelte';

  let {
    // The persisted value: 'never' | 'perRecord' | 'always'.
    value = 'perRecord',
    // Keys the radio group name, so three cards on three routes never share a DOM group.
    activity = 'crafting',
    // The activity's singular record noun, already localized by the caller.
    recordNoun = text('FABRICATE.Admin.Manager.Checks.RecordNoun.Crafting', 'recipe'),
    // The plural of that noun, for the `always` card's "records without one" sentence.
    recordNounPlural = text('FABRICATE.Admin.Manager.Checks.RecordNoun.CraftingPlural', 'Recipes'),
    // A stated reason the policy is inert in the CURRENT mode, or '' when it applies,
    // pre-localized by the caller, which is the surface that knows the mode.
    inertNote = '',
    onChange = () => {},
  } = $props();

  let pendingValue = $state('');
  // Drawn chosen while the latest save is in flight, then whatever the saved system says.
  const holdValue = latestRequestHold((held) => (pendingValue = held));
  const choose = (next) => holdValue(next, () => onChange(next));

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  function interpolate(sentence, replacements) {
    let out = sentence;
    for (const [token, replacement] of Object.entries(replacements)) {
      out = out.split(`{${token}}`).join(replacement);
    }
    return out;
  }

  // The three cards, strictest first, the default in the middle, most permissive last.
  const options = $derived([
    {
      value: 'never',
      icon: 'fas fa-ban',
      label: text('FABRICATE.Admin.Manager.Checks.FailureResults.Never', 'Never'),
      description: text(
        'FABRICATE.Admin.Manager.Checks.FailureResults.NeverDesc',
        'A failed check produces nothing at all.'
      ),
    },
    {
      value: 'perRecord',
      icon: 'fas fa-code-branch',
      label: interpolate(
        text('FABRICATE.Admin.Manager.Checks.FailureResults.PerRecord', 'Decided per {record}'),
        { record: recordNoun }
      ),
      // Gathering's own sentence: a task's failure result is its own, not a claim about most tasks.
      description:
        activity === 'gathering'
          ? text(
              'FABRICATE.Admin.Manager.Checks.FailureResults.PerRecordDescGathering',
              'Each gathering task chooses for itself. A task with no failure result produces nothing.'
            )
          : interpolate(
              text(
                'FABRICATE.Admin.Manager.Checks.FailureResults.PerRecordDesc',
                'Each {record} chooses for itself, so most fail with nothing while a few still yield a failure result.'
              ),
              { record: recordNoun }
            ),
    },
    {
      value: 'always',
      icon: 'fas fa-circle-check',
      label: text('FABRICATE.Admin.Manager.Checks.FailureResults.Always', 'Always'),
      description: interpolate(
        text(
          'FABRICATE.Admin.Manager.Checks.FailureResults.AlwaysDesc',
          'Every failed check produces its failure result. {records} without one produce nothing.'
        ),
        { records: recordNounPlural }
      ),
    },
  ]);
</script>

<InspectorCard data-failure-result-policy={activity}>
  <h3 class="manager-checks-card-title">
    {text(
      'FABRICATE.Admin.Manager.Checks.FailureResults.Heading',
      'Produce a result on a failed check'
    )}
  </h3>
  <p class="manager-muted">
    {text(
      'FABRICATE.Admin.Manager.Checks.FailureResults.Intro',
      'Whether a failed check can still produce something — a ruined ingot, a torn hide, scraps.'
    )}
  </p>
  {#if inertNote}
    <!-- INFO stands: this sentence exists only because the CURRENT configuration makes the
         policy inert, which is exactly the live state the info tint is reserved for. -->
    <Callout tone="info" text={inertNote} data-failure-result-policy-inert />
  {/if}
  <RadioCardGroup
    legend={localizeOr(
      'FABRICATE.Admin.Manager.Checks.FailureResults.Heading',
      'Produce a result on a failed check'
    )}
    {options}
    value={pendingValue || value}
    groupName={`checks-${activity}-failure-result-policy`}
    columns={1}
    data-failure-result-policy-group
    optionDataAttr="data-failure-result-policy-option"
    onChange={choose}
  />
</InspectorCard>
