<!-- Svelte 5 runes mode -->
<!--
  The iterative recipe editor's Requirements tab: the Character Prerequisites a character must
  meet to start the recipe, picked from the world library, and "Who can attempt it", each player
  character judged against the staged choice on its live roll data by the manager services.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `recipe` | the staged recipe draft | `null` | read for `iterative.prerequisiteIds` and its steps |
  | `iterative` | the iterative route model | — | reads `characterPrerequisites`, `attemptRoster(recipe)` and `openPrerequisites` |
  | `text` | the shell's localizer | — | `(key, fallback)` |

  Callbacks:
  - `onUpdateRecipe(patch)` — a staged draft patch writing `iterative.prerequisiteIds`, the key
    dropped when the list empties.

  Invariants:
  - An id the library no longer holds is a danger notice with Remove, never a row.
  - Each roster row's sub-line is the Access tab's `controllerSubline`, so a set of controllers is
    never one "played by" name.
  - A requirement list kept as authored but not a list is a danger notice whose Clear is the only
    write: the checkboxes are disabled and every roster row is blocked, as the start refusal is.
-->
<script>
  import Button from '../../../../components/Button.svelte';
  import EmptyState from '../../../../components/EmptyState.svelte';
  import Field from '../../../../components/Field.svelte';
  import Kicker from '../../../../components/Kicker.svelte';
  import ListRow from '../../../../components/ListRow.svelte';
  import SelectionCheckbox from '../../../../components/SelectionCheckbox.svelte';
  import Notice from '../../../../components/Notice.svelte';
  import { DEFAULT_PREREQUISITE_ICON } from '../../../../../../systems/characterPrerequisites.js';
  import { fill } from '../../../../../../utils/fillPlaceholders.js';
  import { arrayOrEmpty } from '../../../../../../utils/scalars.js';
  import MissingPrerequisiteNotices from '../../iterative/MissingPrerequisiteNotices.svelte';
  import {
    prerequisiteIdsPatch,
    prerequisiteListInvalid,
    prerequisiteOptions,
    splitPrerequisiteIds,
  } from '../../iterative/prerequisitePicks.js';
  import ModifierLibraryRow from '../../ModifierLibraryRow.svelte';
  import { controllerSubline, sublineCopyOf } from '../controllerSubline.js';

  let {
    recipe = null,
    iterative,
    text = (_key, fallback) => fallback,
    onUpdateRecipe = () => {},
  } = $props();

  const library = $derived(arrayOrEmpty(iterative?.characterPrerequisites));
  const options = $derived(prerequisiteOptions(library));
  const authored = $derived(arrayOrEmpty(recipe?.iterative?.prerequisiteIds));
  const chosen = $derived(splitPrerequisiteIds(authored, library));
  const multi = $derived(arrayOrEmpty(recipe?.steps).length > 1);
  const roster = $derived(iterative?.attemptRoster?.(recipe) ?? []);
  const invalid = $derived(prerequisiteListInvalid(recipe?.iterative?.prerequisiteIds));
  const sublineCopy = $derived(sublineCopyOf(text));
  let body = $state(null);
  // Where focus lands once the last gone notice is removed: the first library row, else Manage.
  const focusRequirementControl = () =>
    (
      body?.querySelector('[data-iterative-requirement] input') ??
      body?.querySelector('[data-iterative-requirements-manage]')
    )?.focus();
  const summary = $derived(
    authored.length === 0
      ? text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsNone',
          'No requirements, so anyone can attempt it.'
        )
      : authored.length === 1
        ? text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsOne',
            'A character must meet this requirement to attempt it.'
          )
        : fill(
            text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsAll',
              'A character must meet all {count} to attempt it.'
            ),
            { count: authored.length }
          )
  );
  const iconOf = (id) => library.find((entry) => entry.id === id)?.icon;

  function write(ids) {
    const { prerequisiteIds: _dropped, ...rest } = recipe?.iterative ?? { counters: [] };
    onUpdateRecipe({ iterative: { ...rest, ...prerequisiteIdsPatch(ids) } });
  }

  const toggle = (id, checked) =>
    write(checked ? [...authored, id] : authored.filter((held) => held !== id));

  const meetsOf = (row) => !invalid && row.unmet.length === 0;
  const verdict = (row) =>
    invalid
      ? text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.AttemptBlocked',
          'Blocked until the requirements are fixed'
        )
      : row.unmet.length === 0
        ? text('FABRICATE.Admin.Manager.Recipe.Iterative.AttemptMeets', 'Can attempt it')
        : fill(
            text('FABRICATE.Admin.Manager.Recipe.Iterative.AttemptUnmet', 'Doesn’t meet {names}'),
            { names: row.unmet.map((entry) => entry.name).join(', ') }
          );
</script>

<section
  class="manager-recipe-tab manager-iterative-requirements"
  data-recipe-tab="requirements"
  aria-label={text('FABRICATE.Admin.Manager.Recipe.Tabs.Requirements', 'Requirements')}
>
  <div class="manager-recipe-tab-intro" data-tab-heading>
    <h2 class="manager-recipe-tab-title">
      {text('FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsTitle', 'Requirements')}
    </h2>
    <p class="manager-muted" data-iterative-requirements-hint>
      {text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsHint',
        'What a character must meet to attempt this recipe.'
      )}{#if multi}{text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsHintMulti',
          ' Checked when they start step 1.'
        )}{/if}
    </p>
  </div>

  <div
    class="manager-iterative-requirements-body"
    data-recipe-section="iterative-requirements"
    bind:this={body}
  >
    <Button
      class="manager-iterative-requirements-manage"
      data-iterative-requirements-manage
      onclick={() => iterative?.openPrerequisites?.()}
    >
      <i class="fas fa-user-shield" aria-hidden="true"></i>
      <span
        >{text(
          'FABRICATE.Admin.Manager.Iterative.ManagePrerequisites',
          'Manage prerequisites'
        )}</span
      >
    </Button>

    <div>
      <Kicker
        >{text(
          'FABRICATE.Admin.Manager.Tools.Editor.CharacterPrerequisites',
          'Character prerequisites'
        )}</Kicker
      >
      <p class="manager-muted">
        {text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsShared',
          'Shared by every crafting system.'
        )}
      </p>
    </div>
    {#if invalid}
      <div data-iterative-requirements-fault>
        <Notice
          tone="danger"
          title={text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsInvalid',
            'These requirements can’t be read.'
          )}
          detail={text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsInvalidDetail',
            'They were saved as something other than a list, so no one can start this recipe. Clear them, then choose again.'
          )}
          action={{
            label: text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsClear',
              'Clear requirements'
            ),
            onClick: () => write([]),
          }}
        />
      </div>
    {/if}
    {#if options.length === 0}
      <p class="manager-muted" data-iterative-requirements-library-empty>
        {text(
          'FABRICATE.Admin.Manager.Tools.Editor.NoPrerequisites',
          'No character prerequisites are defined in this world yet. They are defined under World, Rules and resources.'
        )}
      </p>
    {:else}
      <Field
        as="fieldset"
        class="manager-tool-prerequisite-list"
        data-iterative-requirements-list=""
      >
        <legend class="visually-hidden"
          >{text(
            'FABRICATE.Admin.Manager.Tools.Editor.CharacterPrerequisites',
            'Character prerequisites'
          )}</legend
        >
        {#each options as option (option.id)}
          <ModifierLibraryRow
            as="label"
            controlPlacement="leading"
            textLayout="stacked"
            icon={iconOf(option.id) || DEFAULT_PREREQUISITE_ICON}
            label={option.label}
            expression={option.meta}
            class={chosen.known.includes(option.id)
              ? 'manager-tool-prerequisite-row is-active'
              : 'manager-tool-prerequisite-row'}
            rowAttributes={{ 'data-iterative-requirement': option.id }}
          >
            <SelectionCheckbox
              density="compact"
              wrapper="contents"
              value={option.id}
              checked={chosen.known.includes(option.id)}
              disabled={invalid}
              onChange={(checked) => toggle(option.id, checked)}
            />
          </ModifierLibraryRow>
        {/each}
      </Field>
    {/if}
    <MissingPrerequisiteNotices
      ids={chosen.missing}
      scope="recipe"
      {text}
      focusFallback={focusRequirementControl}
      onRemove={(id) => write(authored.filter((held) => held !== id))}
    />
    {#if !invalid}
      <p
        class="manager-muted"
        data-iterative-requirements-summary={authored.length === 0 ? 'none' : 'all'}
      >
        {summary}
      </p>
    {/if}

    <Kicker
      >{text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.AttemptHeading',
        'Who can attempt it'
      )}</Kicker
    >
    {#if roster.length === 0}
      <EmptyState
        compact
        icon="fas fa-users"
        title={text(
          'FABRICATE.Admin.Manager.Recipe.Iterative.AttemptEmpty',
          'No player characters in this world.'
        )}
        data-iterative-attempt-empty
      />
    {:else}
      <div class="manager-iterative-attempt-roster" data-iterative-attempt-roster>
        {#each roster as row (row.id)}
          {@const meets = meetsOf(row)}
          {@const subline = controllerSubline(row, sublineCopy)}
          <ListRow
            name={row.name}
            bodyBasis="fill"
            data-iterative-attempt-row={row.id}
            data-meets={String(meets)}
          >
            {#snippet meta()}{subline}{/snippet}
            {#snippet leading()}<i
                class={meets
                  ? 'fas fa-circle-check manager-iterative-attempt-glyph is-met'
                  : 'fas fa-circle-xmark manager-iterative-attempt-glyph is-unmet'}
                aria-hidden="true"
              ></i>{/snippet}
            {#snippet trailing()}<span
                class="manager-iterative-attempt-verdict"
                data-iterative-attempt-verdict>{verdict(row)}</span
              >{/snippet}
          </ListRow>
        {/each}
      </div>
    {/if}
  </div>
</section>

<style>
  .manager-iterative-requirements-body,
  .manager-iterative-attempt-roster {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    min-width: 0;
  }

  .manager-iterative-requirements-body :global(.manager-iterative-requirements-manage) {
    align-self: flex-start;
  }

  .manager-iterative-attempt-glyph.is-met {
    color: var(--fab-success-text);
  }

  .manager-iterative-attempt-glyph.is-unmet {
    color: var(--fab-danger-text);
  }

  .manager-iterative-attempt-verdict {
    display: block;
    max-width: 14rem;
    color: var(--fab-text-muted);
    font-size: 0.66rem;
    text-align: end;
    overflow-wrap: anywhere;
  }
</style>
