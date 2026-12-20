<!-- Svelte 5 runes mode -->
<!--
  Validation tab for the recipe editor: checks grouped (Ingredients / Results / Resolution /
  Requirements), each group an uppercase icon-led label over a bordered container of rows. Each
  row carries a three-state status — pass / warn / block — derived from the OWNING issue's
  `severity` plus `blocks === 'enable'`, the merged issue text as a `detail` sub-line and a View
  deep link.

  It reuses the ONE `evaluateRecipeReadiness` evaluator the rail's mini-list also reads rather
  than introducing a second one that could disagree; the category map below is display metadata
  only. The MARKUP is `EditorValidationSurface`'s, and every `data-*` hook this tab shipped is
  preserved through `hookAttrs`, `countAttrs`, `viewDataAttr` and each row's own `dataAttrs`.
  With `iterativeReadiness` the Steps group comes first, holding the iterative checks and the
  iterative issues on Overview, each worded as the system Validation tab words its code.
-->
<script>
  import EditorValidationSurface from '../../../components/EditorValidationSurface.svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import { localizeActivationIssue } from '../../../../../utils/recipeActivationMessages.js';
  import { fill } from '../../../../../utils/fillPlaceholders.js';
  import {
    iterativeIssueSentence,
    iterativeProvenanceLabel,
  } from '../iterative/iterativeFaultCopy.js';
  import {
    countRecipeReadiness,
    evaluateRecipeReadiness,
    recipeValidationRowStates,
  } from './recipeReadiness.js';

  let {
    recipe = null,
    componentTagOptions = [],
    // The system's components ({ id, name }), which name a repeated All-of part.
    componentOptions = [],
    routingProvider = null,
    routedOutcomeTierOptions = [],
    alchemy = null,
    signatureConflicts = [],
    // The system's unfiltered recipes, which a knowledge result's taught recipe resolves against.
    systemRecipes = [],
    // A progressive system awards every stage in order, so a set may hold no choice group.
    progressive = false,
    // The iterative route model's `recipeReadinessInput`, in an iterative system only.
    iterativeReadiness = null,
    onSelectIssue = () => {},
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const readiness = $derived(
    evaluateRecipeReadiness(recipe || {}, {
      systemComponents: componentTagOptions,
      componentOptions,
      systemRecipes,
      routingProvider,
      routedOutcomeTierOptions,
      alchemy,
      signatureConflicts,
      progressive,
      iterative: iterativeReadiness,
    })
  );

  const CHECK_LABELS = {
    hasName: ['CheckName', 'Has a name'],
    hasIngredientSet: ['CheckIngredientSet', 'Every step has at least one ingredient set'],
    hasResultGroup: ['CheckResultGroup', 'Every step has at least one result set'],
    stepsNamed: ['CheckStepsNamed', 'Every step is named'],
    noDuplicateMatches: ['CheckNoDuplicateMatches', 'No duplicate component or tag matches'],
    allOfOptionsValid: ['CheckAllOfOptionsValid', 'Every “All of” option is complete and clear'],
    noRequirementOverlap: ['CheckNoRequirementOverlap', 'No overlapping ingredient requirements'],
    routedResultGroupsRouted: [
      'CheckRoutedResultGroupsRouted',
      'Every check-mode result set is assigned a check outcome',
    ],
    routedOutcomeTiersProduced: [
      'CheckRoutedOutcomeTiersProduced',
      'Every check success outcome produces a result set',
    ],
    routedResultGroupsReachable: [
      'CheckRoutedResultGroupsReachable',
      'Every result set is reached by an ingredient set',
    ],
    taughtRecipesResolve: [
      'CheckTaughtRecipesResolve',
      'Every recipe it teaches is in this system',
    ],
    choiceGroupsValid: ['CheckChoiceGroupsValid', 'Every choice of rewards is complete'],
    noDuplicateResults: ['CheckNoDuplicateResults', 'No result entry is listed twice'],
    alchemyResultSelection: ['CheckAlchemyResultSelection', 'Resolves to exactly one result set'],
    noSignatureCollision: [
      'CheckNoSignatureCollision',
      'No ingredient-signature collision with another recipe',
    ],
  };
  const ISSUE_LABELS = {
    noName: ['IssueNoName', 'The recipe needs a name.'],
    noIngredientSet: ['IssueNoIngredientSet', 'A step has no ingredient set.'],
    noResultGroup: ['IssueNoResultGroup', 'A step has no result set.'],
    disabledIncomplete: [
      'IssueDisabledIncomplete',
      'The recipe is disabled and cannot be enabled until its requirements are complete.',
    ],
    duplicateAlternative: [
      'IssueDuplicateAlternative',
      'An OR group repeats the same component or tag match.',
    ],
    duplicateRequirement: [
      'IssueDuplicateRequirement',
      'A set repeats the same ingredient requirement.',
    ],
    requirementOverlap: [
      'IssueRequirementOverlap',
      'Two requirements in a set can be satisfied by the same component (ambiguous).',
    ],
    unroutedResultGroup: [
      'IssueUnroutedResultGroup',
      'A result set is not assigned to any check outcome and will never be produced.',
    ],
    unproducedOutcomeTier: [
      'IssueUnproducedOutcomeTier',
      'A check outcome is not assigned to any result set, so it produces nothing.',
    ],
    unreachableResultGroup: [
      'IssueUnreachableResultGroup',
      'No ingredient set reaches a result set, so it will never be produced.',
    ],
    missingTaughtRecipe: [
      'IssueMissingTaughtRecipe',
      'A result teaches a recipe that is no longer in this system, so every craft is refused.',
    ],
    choiceGroupInProgressive: [
      'IssueChoiceGroupInProgressive',
      'A progressive system awards every stage in order, so a result set cannot hold a choice of rewards.',
    ],
    choiceGroupTooFew: [
      'IssueChoiceGroupTooFew',
      'A choice of rewards holds fewer than two alternatives.',
    ],
    choiceGroupSettings: [
      'IssueChoiceGroupSettings',
      'A choice of rewards names a chooser or an award rule Fabricate does not recognise.',
    ],
    choiceGroupSelection: [
      'IssueChoiceGroupSelection',
      'A rolled choice of rewards has no selection roll, or one that cannot be rolled.',
    ],
    choiceGroupRanges: [
      'IssueChoiceGroupRanges',
      'A rolled choice of rewards needs a range of whole numbers on every alternative, with no two overlapping and none running backwards.',
    ],
    choiceGroupCount: [
      'IssueChoiceGroupCount',
      'An up-to choice of rewards needs one count: a positive whole number, or a roll that can be rolled.',
    ],
    alchemyResultSelection: [
      'IssueAlchemyResultSelection',
      'An alchemy recipe must resolve to exactly one result set before it can be enabled.',
    ],
    // An All-of issue names its requirement by name, else by position: the second key.
    allOfPartEmpty: [
      'IssueAllOfPartEmpty',
      '{name}, option {option}, needs something chosen for every row.',
      'IssueAllOfPartEmptyAt',
      'Requirement {requirement}, option {option}, needs something chosen for every row.',
    ],
    allOfPartRepeated: [
      'IssueAllOfPartRepeated',
      '{name}, option {option}, lists {part} twice, so combine them into one row with the total amount.',
      'IssueAllOfPartRepeatedAt',
      'Requirement {requirement}, option {option}, lists {part} twice, so combine them into one row with the total amount.',
    ],
    // A result All-of names its result set by name, else by position: the second key.
    resultAllOfPartEmpty: [
      'IssueResultAllOfPartEmpty',
      '{name}, option {option}, needs something chosen for every row.',
      'IssueResultAllOfPartEmptyAt',
      'Result set {set}, option {option}, needs something chosen for every row.',
    ],
    resultAllOfTooFew: [
      'IssueResultAllOfTooFew',
      '{name}, option {option}, needs two or more results.',
      'IssueResultAllOfTooFewAt',
      'Result set {set}, option {option}, needs two or more results.',
    ],
    allOfTooLong: [
      'IssueAllOfTooLong',
      '{name}, option {option}, is long for players, who see one tile per requirement, so consider splitting it.',
      'IssueAllOfTooLongAt',
      'Requirement {requirement}, option {option}, is long for players, who see one tile per requirement, so consider splitting it.',
    ],
  };

  // Display grouping only. A check id not listed falls into "requirements".
  const CHECK_CATEGORY = {
    hasIngredientSet: 'ingredients',
    noDuplicateMatches: 'ingredients',
    allOfOptionsValid: 'ingredients',
    noRequirementOverlap: 'ingredients',
    hasResultGroup: 'results',
    routedResultGroupsRouted: 'results',
    routedOutcomeTiersProduced: 'results',
    routedResultGroupsReachable: 'results',
    taughtRecipesResolve: 'results',
    choiceGroupsValid: 'results',
    noDuplicateResults: 'results',
    alchemyResultSelection: 'resolution',
    hasName: 'requirements',
    stepsNamed: 'requirements',
    noSignatureCollision: 'requirements',
  };

  const GROUP_ORDER = [
    ['steps', 'GroupSteps', 'Steps', 'fas fa-list-ol'],
    ['ingredients', 'GroupIngredients', 'Ingredients', 'fas fa-flask'],
    ['results', 'GroupResults', 'Results', 'fas fa-box-open'],
    ['resolution', 'GroupResolution', 'Resolution', 'fas fa-dice-d20'],
    ['requirements', 'GroupRequirements', 'Requirements', 'fas fa-clipboard-check'],
  ];

  /** An iterative check's words: Counters are set up, else its step's. */
  function iterativeCheckLabel(id) {
    if (id === 'iterativeCounters') {
      return text(
        'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeCounters',
        'Counters are set up'
      );
    }
    if (id === 'iterativeStep:single') {
      return text(
        'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeSingleStep',
        'The step’s counters, end rules and routes resolve'
      );
    }
    const index = Number(id.slice('iterativeStep:'.length));
    const name = String(recipe?.steps?.[index]?.name ?? '').trim();
    const sentence = name
      ? text(
          'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeStep',
          'Step {n}, {name}: counters, end rules and routes resolve'
        )
      : text(
          'FABRICATE.Admin.Manager.Recipe.Validation.CheckIterativeStepUnnamed',
          'Step {n}: counters, end rules and routes resolve'
        );
    return fill(sentence, { n: index + 1, name });
  }

  const isIterativeCheck = (id) => id === 'iterativeCounters' || id.startsWith('iterativeStep:');

  // In iterative a step before the last may have no result set (`resultGroupRequired`).
  const ITERATIVE_RESULT_GROUP_LABEL = [
    'CheckResultGroupIterative',
    'The last step has at least one result set',
  ];

  // The iterative Requirements pass and the per-result-set rows, worded from their own payload.
  const PROVENANCE_CATEGORY = {
    iterativeRequirements: 'requirements',
    iterativeResultSet: 'results',
  };
  const provenanceCategory = (id) => PROVENANCE_CATEGORY[id.split(':')[0]];

  function checkLabel(id, check) {
    if (provenanceCategory(id)) return iterativeProvenanceLabel(check, text);
    if (isIterativeCheck(id)) return iterativeCheckLabel(id);
    const iterativeGroup = iterativeReadiness && id === 'hasResultGroup';
    const meta = iterativeGroup ? ITERATIVE_RESULT_GROUP_LABEL : CHECK_LABELS[id] || [id, id];
    return text(`FABRICATE.Admin.Manager.Recipe.Validation.${meta[0]}`, meta[1]);
  }

  function issueTitle(issue) {
    if (issue.iterativeCode) {
      const sentence = iterativeIssueSentence(
        {
          code: issue.iterativeCode,
          message: issue.message,
          counterName: issue.counterName,
          actionName: issue.actionName,
        },
        text
      );
      const prefix = issue.stepName || issue.entityName;
      return prefix ? `${prefix}: ${sentence}` : sentence;
    }
    // A coded issue carries the activation message the save path raises for the same fault.
    if (issue.code) {
      return localizeActivationIssue(
        { code: issue.code, params: issue.params, message: issue.message },
        localize
      );
    }
    const labels = ISSUE_LABELS[issue.id] || [issue.id, issue.id];
    const at = issue.params?.requirement != null || issue.params?.set != null;
    const meta = at && labels[2] ? labels.slice(2) : labels;
    const worded = text(`FABRICATE.Admin.Manager.Recipe.Validation.${meta[0]}`, meta[1]);
    // An issue naming its place, as an All-of option does, fills its slots from `params`.
    const base = issue.params ? fill(worded, issue.params) : worded;
    return issue.stepName ? `${issue.stepName}: ${base}` : base;
  }

  /**
   * The two per-row hooks this tab has always emitted, as the bag the surface spreads. Built
   * conditionally rather than with `undefined` values, because absent and present-but-empty are
   * different DOM states to the `[data-issue]` presence selector every consumer uses.
   *
   * @param {string} checkId the check row's id, empty for an issue-only row
   * @param {boolean} satisfied whether the check holds
   * @param {string} issueId the owning issue's id, empty when the check holds
   * @returns {object} the row's `data-*` bag
   */
  function rowAttrs(checkId, satisfied, issueId) {
    const attrs = {};
    if (checkId) attrs['data-satisfied'] = satisfied;
    if (issueId) attrs['data-issue'] = issueId;
    return attrs;
  }

  // WHICH GROUP AN ISSUE-ONLY ROW JOINS, by the route it deep-links to: it has no check for
  // `CHECK_CATEGORY` to place it, so its destination does.
  const ISSUE_TARGET_GROUP = {
    ingredients: 'ingredients',
    results: 'results',
    overview: 'requirements',
  };

  /** The group a row joins: an iterative check, or an iterative issue on Overview, joins Steps. */
  function rowCategory(checkId, issue) {
    if (checkId) {
      if (isIterativeCheck(checkId)) return 'steps';
      return provenanceCategory(checkId) || CHECK_CATEGORY[checkId] || 'requirements';
    }
    if (issue?.iterativeCode && issue.target === 'overview') return 'steps';
    return ISSUE_TARGET_GROUP[issue?.target] || 'requirements';
  }

  // ONE ROW PER CHECK, borrowing the owning issue when the check fails, then one row per issue no
  // check claimed. The pairing and the STATUS come from {@link recipeValidationRowStates} and
  // this maps them onto copy, taking the status verbatim so the tab strip's badge cannot report
  // a number this list contradicts.
  const checksById = $derived(new Map(readiness.checks.map((check) => [check.id, check])));
  const rows = $derived(
    recipeValidationRowStates(readiness).map(({ checkId, issue, status }) => ({
      id: checkId,
      category: rowCategory(checkId, issue),
      status,
      title: checkId ? checkLabel(checkId, checksById.get(checkId)) : issueTitle(issue),
      detail: checkId && issue ? issueTitle(issue) : '',
      dataAttrs: rowAttrs(checkId, checkId ? status === 'pass' : false, issue ? issue.id : ''),
      target: issue ? issue.target || '' : '',
      // The CONTROL half, forwarded verbatim rather than derived: `recipeReadiness.js` alone
      // knows WHICH requirement or result set a failing check is about.
      focusTarget: issue ? issue.focusTarget || '' : '',
      ...(issue?.target === 'requirements' && {
        viewLabel: text(
          'FABRICATE.Admin.Manager.Recipe.Validation.GoToRequirements',
          'Go to requirements'
        ),
      }),
    }))
  );

  const groups = $derived(
    GROUP_ORDER.map(([id, labelKey, labelFallback, icon]) => ({
      id,
      icon,
      label: text(`FABRICATE.Admin.Manager.Recipe.Validation.${labelKey}`, labelFallback),
      rows: rows.filter((row) => row.category === id),
    })).filter((group) => group.rows.length > 0)
  );

  // THE AGGREGATE SUMMARY. The grouped rows below say what each check does; nothing said the
  // at-a-glance STATE, so this is a header over them rather than a duplicate of them.
  //
  // THE COUNTS ARE A TALLY OF THE ROWS ABOVE, not a second reading of `readiness` beside them.
  // Reading the same object is NOT enough, because the rows are not the issues: `stepsNamed` has
  // no `CHECK_TO_ISSUES` entry, so an unnamed step paints an amber row that raised no issue and
  // the verdict read "All clear" over it; and a `blocks: 'enable'` issue graded `warning` draws a
  // BLOCK row while counting as a warning, which this producer cannot reach today only because
  // all seven such issues are also `critical`. `countRecipeReadiness` tallies the SAME row states
  // the list is built from, and the editor shell's tab badge reads that one function too.
  const counts = $derived(countRecipeReadiness(readiness));
  const summaryStatus = $derived(
    counts.blocking > 0 ? 'blocked' : counts.warnings > 0 ? 'warning' : 'clear'
  );
  const summaryMeta = $derived(
    summaryStatus === 'blocked'
      ? {
          icon: 'fas fa-circle-xmark',
          title: text('FABRICATE.Admin.Manager.Validation.SummaryBlocked', 'Cannot be enabled'),
          sub: text(
            'FABRICATE.Admin.Manager.Recipe.Validation.SummaryBlockedSub',
            'Clear every blocking issue before this recipe can be enabled.'
          ),
        }
      : summaryStatus === 'warning'
        ? {
            icon: 'fas fa-triangle-exclamation',
            title: text(
              'FABRICATE.Admin.Manager.Validation.SummaryWarnings',
              'Enabled with warnings'
            ),
            sub: text(
              'FABRICATE.Admin.Manager.Validation.SummaryWarningsSub',
              'Saves and enables — review the warnings when you can.'
            ),
          }
        : {
            icon: 'fas fa-circle-check',
            title: text('FABRICATE.Admin.Manager.Validation.SummaryAllClear', 'All clear'),
            sub: text(
              'FABRICATE.Admin.Manager.Recipe.Validation.SummaryAllClearSub',
              'Every structural check passes. Ready to enable.'
            ),
          }
  );

  // THE PILL WORDS AND THE COUNT WORDS ARE NOT PASSED AT ALL: they are `EditorValidationSurface`'s
  // shared vocabulary, so the words this tab renders and the words every other validation surface
  // renders are one string each. The three status ICONS are shared the same way.
  const tabTitle = $derived(text('FABRICATE.Admin.Manager.Recipe.Validation.Title', 'Validation'));
</script>

<EditorValidationSurface
  title={tabTitle}
  intro={text(
    'FABRICATE.Admin.Manager.Recipe.Validation.Intro',
    'A recipe saves even while incomplete, but only enables when every blocking issue is cleared.'
  )}
  summary={{
    status: summaryStatus,
    icon: summaryMeta.icon,
    title: summaryMeta.title,
    sub: summaryMeta.sub,
  }}
  {counts}
  {groups}
  viewDataAttr="data-recipe-issue-view"
  hookAttrs={{
    root: { 'data-recipe-tab': 'validation', 'aria-label': tabTitle },
    summaryRow: { 'data-recipe-section': 'validation-summary' },
    summary: { 'data-recipe-validation-summary': summaryStatus },
    counts: { 'data-recipe-validation-counts': '' },
  }}
  countAttrs={{
    passing: { 'data-recipe-count-passing': '' },
    warnings: { 'data-recipe-count-warnings': '' },
    blocking: { 'data-recipe-count-blocking': '' },
  }}
  {onSelectIssue}
/>
