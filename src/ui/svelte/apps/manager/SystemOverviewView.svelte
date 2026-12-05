<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): the system validation report, shared by the System Overview Validation tab and Crafting › Validation; it converges onto `EditorValidationSurface` in slice 3 (issue 3205) rather than being offered as a vocabulary member -->
<!--
  GM system-overview view. Renders the pure `evaluateSystemValidation` report
  (computed in the admin store from the selected system's recipes / environments
  / components) grouped by issue `kind`, with a per-row severity chip and a
  per-kind deep-link button. Each row deep-links to the entity's editor via the
  `onSelectIssue(issue)` callback the root wires to its existing selection
  helpers (`editRecipe` / `editEnvironment` / `editComponent`), mirroring the
  `RecipeValidationTab` deep-link pattern. GM-only by construction: the whole
  crafting manager admin is GM-scoped.
-->
<script>
  import Chip from '../../components/Chip.svelte';
  import Button from '../../components/Button.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { labelled } from './iterative/counterRuleSources.js';
  import { everySessionName } from './iterative/everySessionName.js';
  import { iterativeIssueSentence } from './iterative/iterativeFaultCopy.js';
  import { overviewIssueGroup } from './systemOverviewDeepLinks.js';

  let {
    // `{ issues, counts, blocksSystem }` from `evaluateSystemValidation`.
    report = {
      issues: [],
      counts: { critical: 0, warning: 0, info: 0, blockers: 0 },
      blocksSystem: false,
    },
    // The selected system, whose iterative library names an every-session issue by its change.
    system = null,
    onSelectIssue = () => {},
    // The landmark's name; absent, the page's own "System overview".
    label,
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  // An every-session effect has no name of its own, so its row reads its description or change.
  function entityName(issue) {
    if (issue.entityKind !== 'everySession') return issue.entityName;
    const library = system?.iterative;
    const list = Array.isArray(library?.everySession) ? library.everySession : [];
    const entry = list.find((candidate) => candidate?.id === issue.entityId);
    if (!entry) return issue.entityName;
    return everySessionName(entry, labelled(library?.counters), text);
  }

  // Stable group order so the system blockers surface first, then the library, then per-entity gaps.
  const KIND_ORDER = [
    'system',
    'counter',
    'action',
    'sessions',
    'statusesAdjustmentsAndValues',
    'recipe',
    'environment',
    'task',
    'event',
    'salvage',
  ];

  const KIND_LABELS = {
    system: ['GroupSystem', 'System blockers'],
    counter: ['GroupCounter', 'Counters'],
    action: ['GroupAction', 'Actions'],
    sessions: ['GroupSessions', 'Sessions'],
    statusesAdjustmentsAndValues: [
      'GroupStatusesAdjustmentsAndValues',
      'Statuses, adjustments and values',
    ],
    recipe: ['GroupRecipe', 'Recipes'],
    environment: ['GroupEnvironment', 'Gathering environments'],
    task: ['GroupTask', 'Gathering tasks'],
    event: ['GroupEvent', 'Gathering events'],
    salvage: ['GroupSalvage', 'Component salvage'],
  };

  // Per-kind deep-link button labels. The `system` kind is the overview itself,
  // so it carries no deep-link button.
  const KIND_LINK_LABELS = {
    counter: ['LinkCounter', 'Open counter'],
    action: ['LinkAction', 'Open action'],
    sessions: ['LinkSessions', 'Open sessions'],
    statusesAdjustmentsAndValues: ['LinkSessions', 'Open sessions'],
    recipe: ['LinkRecipe', 'Open recipe'],
    environment: ['LinkEnvironment', 'Open environment'],
    task: ['LinkTask', 'Open gathering task'],
    event: ['LinkEvent', 'Open gathering event'],
    salvage: ['LinkSalvage', 'Open component'],
  };

  // Per-issue-code message. The aggregator carries a stable default string for
  // headless callers; the UI layer maps the code to localized copy here. The
  // `…Task` / `…Event` split is kept distinct (no combined "task or event" copy).
  const ISSUE_LABELS = {
    noName: ['IssueNoName', 'The recipe needs a name.'],
    noIngredientSet: ['IssueNoIngredientSet', 'A step has no ingredient set.'],
    noResultGroup: ['IssueNoResultGroup', 'A step has no result set.'],
    duplicateAlternative: ['IssueDuplicateAlternative', 'An OR group repeats the same match.'],
    duplicateRequirement: [
      'IssueDuplicateRequirement',
      'A set repeats the same ingredient requirement.',
    ],
    requirementOverlap: [
      'IssueRequirementOverlap',
      'Two requirements in a set can be satisfied by the same component.',
    ],
    unroutedResultGroup: [
      'IssueUnroutedResultGroup',
      'A result set is not assigned to any check outcome.',
    ],
    unproducedOutcomeTier: [
      'IssueUnproducedOutcomeTier',
      'A check outcome produces no result set.',
    ],
    unreachableResultGroup: [
      'IssueUnreachableResultGroup',
      'A result set is not reached by any ingredient set.',
    ],
    missingTaughtRecipe: [
      'IssueMissingTaughtRecipe',
      'A result teaches a recipe that is no longer in this system.',
    ],
    choiceGroupInProgressive: [
      'IssueChoiceGroupInProgressive',
      'A result set holds a choice of rewards, which a progressive system cannot award.',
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
      'A rolled choice of rewards has no selection roll that can be rolled.',
    ],
    choiceGroupRanges: [
      'IssueChoiceGroupRanges',
      'A rolled choice of rewards has a missing, backwards, fractional or overlapping range.',
    ],
    choiceGroupCount: [
      'IssueChoiceGroupCount',
      'An up-to choice of rewards does not say how many it awards.',
    ],
    resultDuplicate: [
      'IssueResultDuplicate',
      'A recipe or step lists the same result entry twice, so it cannot be saved.',
    ],
    alchemyResultSelection: [
      'IssueAlchemyResultSelection',
      'An alchemy recipe does not resolve to exactly one result set.',
    ],
    signatureCollision: [
      'IssueSignatureCollision',
      'The recipe shares its ingredient signature with another recipe.',
    ],
    disabledIncomplete: [
      'IssueDisabledIncomplete',
      'The recipe is disabled and cannot be enabled until its gaps are fixed.',
    ],
    noAvailableTasks: [
      'IssueNoAvailableTasks',
      'The environment composes no available gathering tasks.',
    ],
    activeNoComposition: [
      'IssueActiveNoComposition',
      'The environment is on but composes no available tasks.',
    ],
    staleIncluded: [
      'IssueStaleIncluded',
      'The environment includes a record that does not match it, and composes it anyway.',
    ],
    noScene: ['IssueNoScene', 'The environment has no linked scene.'],
    noEventsAtDanger: [
      'IssueNoEventsAtDanger',
      'The environment carries danger but composes no events.',
    ],
    taskNoDescription: ['IssueTaskNoDescription', 'A gathering task has no description.'],
    locallyExcluded: ['IssueLocallyExcluded', 'Some records are excluded for this environment.'],
    invalidSalvage: [
      'IssueInvalidSalvage',
      'The component salvage is invalid for the current salvage mode.',
    ],
    routedCheckNoFormula: [
      'IssueRoutedCheckNoFormula',
      'This routed system has no crafting check roll formula; recipes that route by the check provider will not resolve until one is configured.',
    ],
    salvageRoutedNoFormula: [
      'IssueSalvageRoutedNoFormula',
      'Routed salvage has no roll formula; salvage will not resolve until one is configured.',
    ],
    salvageRoutedNoTiers: [
      'IssueSalvageRoutedNoTiers',
      'Routed salvage has no outcome tiers; configure salvage outcome tiers so salvage can be routed.',
    ],
    progressiveNoCheck: [
      'IssueProgressiveNoCheck',
      'Progressive mode requires a configured progressive crafting check.',
    ],
    progressiveNoDifficulty: [
      'IssueProgressiveNoDifficulty',
      'Progressive mode requires at least one component with a difficulty of 1 or more.',
    ],
    alchemyCheckNoFormula: [
      'IssueAlchemyCheckNoFormula',
      'The alchemy check mode is Simple or Tiered but no crafting check roll formula is configured; no brew can resolve until one is set.',
    ],
    alchemySignatureCollision: [
      'IssueAlchemySignatureCollision',
      'Two recipes share an ingredient signature, so alchemy attempts are ambiguous.',
    ],
  };

  const issues = $derived(Array.isArray(report?.issues) ? report.issues : []);
  const counts = $derived(report?.counts || { critical: 0, warning: 0, info: 0, blockers: 0 });

  // Group issues by kind, preserving KIND_ORDER and dropping empty groups.
  const groups = $derived(
    KIND_ORDER.map((kind) => ({
      kind,
      issues: issues.filter((issue) => overviewIssueGroup(issue) === kind),
    })).filter((group) => group.issues.length > 0)
  );

  function groupLabel(kind) {
    const meta = KIND_LABELS[kind] || [kind, kind];
    return text(`FABRICATE.Admin.Manager.SystemOverview.${meta[0]}`, meta[1]);
  }

  function kindLinkLabel(kind) {
    const meta = KIND_LINK_LABELS[kind];
    if (!meta) return '';
    return text(`FABRICATE.Admin.Manager.SystemOverview.${meta[0]}`, meta[1]);
  }

  function issueMessage(issue) {
    const iterative = iterativeIssueSentence(issue, text);
    if (iterative) return iterative;
    const meta = ISSUE_LABELS[issue.code] || [issue.code, issue.message || issue.code];
    return text(`FABRICATE.Admin.Manager.SystemOverview.${meta[0]}`, meta[1]);
  }

  function severityTone(severity) {
    if (severity === 'critical') return 'danger';
    if (severity === 'warning') return 'warning';
    return 'neutral';
  }

  function severityLabel(severity) {
    return text(`FABRICATE.Admin.Manager.SystemOverview.Severity.${severity}`, severity);
  }

  // Environment-derived issues (environment/task/event) deep-link by selecting
  // the OWNING environment, so they need an `environmentId` to resolve; recipe
  // and salvage issues resolve via their own `entityId`. The `system` kind is
  // the overview itself, so it has no per-row deep link.
  // Sessions-screen groups link only the entities that screen edits row by row.
  const SESSIONS_LINK_GROUPS = new Set(['sessions', 'statusesAdjustmentsAndValues']);
  const SESSIONS_LINK_ENTITIES = new Set([
    'status',
    'everySession',
    'actionAdjustment',
    'recipeValue',
  ]);
  const ENVIRONMENT_KINDS = new Set(['environment', 'task', 'event']);

  function canDeepLink(issue) {
    const group = overviewIssueGroup(issue);
    if (!KIND_LINK_LABELS[group]) return false;
    if (ENVIRONMENT_KINDS.has(group)) return Boolean(issue.environmentId);
    if (SESSIONS_LINK_GROUPS.has(group) && !SESSIONS_LINK_ENTITIES.has(issue.entityKind))
      return false;
    return Boolean(issue.entityId);
  }
</script>

<main
  class="manager-main manager-system-overview-main"
  data-system-overview
  aria-label={label ?? text('FABRICATE.Admin.Manager.SystemOverview.Title', 'System overview')}
>
  <!--
    THE COUNTS ROW STAYS ON THE VALIDATION SURFACE (issue 1515). The route's page header moved
    to the manager shell, which now names the SYSTEM in its `<h1>`; the kicker, heading and
    description this section used to carry are retired with it. The counts are not header
    chrome — `openspec/specs/design-system/spec.md` requires the validation surface itself to
    carry them — so the row is lifted out of the deleted `<section>` and kept as a direct child
    of `.manager-main`, with `data-system-overview-counts` unchanged.

    AND IT SPEAKS THE SPEC'S CLOSED VOCABULARY, AS THE SUBSET IT CAN SUPPLY. Cited by
    REQUIREMENT rather than by line, because a line cite into `openspec/specs/design-system/spec.md`
    rots on the next edit above it: the requirement "One blocking notice, and non-blocking notices
    stack" gives the validation surface "passing, warning and blocking counts", and the requirement
    "Validation is one screen everywhere" fixes their ORDER and closes the vocabulary — "pass, then
    warning, then blocking", of which "a site reports the subset it can answer rather than choosing
    an order or inventing a fourth". This row used to read `critical / warnings / notes`, which
    agreed with the spec on one word of three. Reconciled per the maintainer ruling on issue 1515:

      - `passing` is OMITTED, not invented. The report is `evaluateSystemValidation`'s, which
        counts ISSUES and never checks run, so there is no denominator here and no pass figure
        to derive; a "0 passing" or a "2 of 40" would both be a number this surface made up.
      - `warning` and `blocking` render, in the spec's relative order. `blocking` reads
        `counts.critical`, because `critical` is the REPORT's severity name for the same fact
        and only the surface's own copy is governed by the vocabulary.
      - `info` gains no chip, because a fourth word is not in a closed vocabulary to add. It
        loses nothing: the groups below draw a row per issue with that issue's own severity
        chip, whatever its severity.
  -->
  <div class="manager-chip-row manager-system-overview-counts" data-system-overview-counts>
    <Chip tone="warning" data-overview-count="warning"
      >{counts.warning}
      {text('FABRICATE.Admin.Manager.SystemOverview.CountWarning', 'warnings')}</Chip
    >
    <Chip tone="danger" data-overview-count="blocking"
      >{counts.critical}
      {text('FABRICATE.Admin.Manager.SystemOverview.CountBlocking', 'blocking')}</Chip
    >
  </div>

  {#if report?.blocksSystem === true}
    <div
      class="manager-environment-comp-callout manager-system-overview-blocker"
      role="note"
      data-system-overview-blocker
    >
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
      <span
        >{text(
          'FABRICATE.Admin.Manager.SystemOverview.BlockerNote',
          'This system has a blocker: players cannot see or use any of its recipes until it is resolved.'
        )}</span
      >
    </div>
  {/if}

  {#if groups.length === 0}
    <section class="manager-task-core-card" data-system-overview-empty>
      <p class="manager-muted">
        {text(
          'FABRICATE.Admin.Manager.SystemOverview.Empty',
          'No validation issues detected. Everything in this system is ready to use.'
        )}
      </p>
    </section>
  {:else}
    {#each groups as group (group.kind)}
      <section
        class="manager-task-core-card manager-system-overview-group"
        data-system-overview-group={group.kind}
      >
        <h3 class="manager-card-title">
          {groupLabel(group.kind)}
          <Chip tone="neutral">{group.issues.length}</Chip>
        </h3>
        <ul class="manager-system-overview-list">
          {#each group.issues as issue, index (issue.code + ':' + (issue.entityId ?? '') + ':' + index)}
            <li
              class="manager-system-overview-row"
              data-overview-issue={issue.code}
              data-overview-kind={issue.kind}
            >
              <Chip tone={severityTone(issue.severity)} data-overview-severity={issue.severity}
                >{severityLabel(issue.severity)}</Chip
              >
              <span class="manager-system-overview-entity">{entityName(issue)}</span>
              <span class="manager-system-overview-message">{issueMessage(issue)}</span>
              {#if canDeepLink(issue)}
                <!-- Ghost (issue 1118, row 21). The quiet NAVIGATIONAL verb of
                     `ui-visual-style/spec.md` — it moves the GM to the record and changes
                     nothing. One per issue row, in a list whose SEVERITY CHIP is the loud
                     thing: a solid control repeated down every row out-shouts the ranking
                     the list exists to present. -->
                <Button
                  role="ghost"
                  class="manager-system-overview-link"
                  data-overview-link={overviewIssueGroup(issue)}
                  onclick={() => onSelectIssue(issue)}
                >
                  {kindLinkLabel(overviewIssueGroup(issue))}
                </Button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</main>
