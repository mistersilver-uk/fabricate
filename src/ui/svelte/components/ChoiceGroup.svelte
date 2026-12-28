<!-- Svelte 5 runes mode -->
<!--
  The choice group: one requirement inside a set (the data model's `ingredientGroup`), satisfied by
  ANY one of its alternatives. Two or more render 8px apart, with no separator, inside the
  `Any one of` box, whose member rows draw no `or…` (a member may offer `and`, which makes it an
  All-of Alternative); a single alternative renders as a bare `PickerRow allowAny`. It
  emits a shallow-updated copy via `onChange(nextGroup)` and is dropped entirely via `onRemove()`.
  The ingredient side is `ChoiceGroupIngredient.svelte`, handed every prop the result side does not
  read.

  The bare row's `or…` and the box's one `Alternative` adder open the same kind menu, one heading
  per side over one subset in one order, and both append an OR alternative for the row's own field
  to name. Their wording is `openspec/specs/ui-entity-editors/spec.md` → "Adding a requirement, and
  adding an alternative".

  `offer` is the consume side's `{ kinds, readonlyKinds, catalogue }` (a recipe's ingredients, or
  a companion's requirements), which `src/ui/presenters/ingredientOffer.js` builds from a system's
  records, or a result set's on the result side, whose `labels` its bare rows read as their own,
  whose `rowTarget(entry)` names a bare row's Validation target, on its remove, and whose `choices`
  lets a set that is no `reward` set convert; the group reads no record and no host itself.

  `side="result"` draws the result-side form: `group` is one result entry. A flat result is a bare
  row, whose `or…` converts it on a `reward` or `choices` set; a choice group is the box under
  `ChoiceGroupAwardHeader`, its rolled members carrying `PickerRowRangeCell`, and a member removed
  down to one unwraps it (`resultGroupEdits.js`). A player-chooses member may offer `and`; an All-of
  member is `allOfBox`'s, its range in its header, else, mapped or unboxed, a removable chip.

  The mapped form, the published one: a `group` holding `members`, each a `PickerRow` value which
  may carry a `selectionRange`, beside the optional `chooser`, `awardStrategy`, `awardCount` and
  `awardCountFormula` (and `selectionFormula` and `withReplacement`, which the header writes). Its
  rows read and write the values as they are, so a member of any kind round-trips unchanged; a
  removed member leaves the group a group, and the last one calls `onRemove()`. On the result side
  it is always the box; on the ingredient side one member is the bare row, and none draws the adder
  alone, so the first member is added as any other.

  Copy: `anyOneOfHint`, `orHint`, `addAlternativeLabel` and `kindLabels` are the caller's own words,
  each winning over the localized one where non-empty; every other word localizes through the
  `APP_LOCALIZER` context, and a mount with none draws the English.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import PickerRow from './PickerRow.svelte';
  import Chip from './Chip.svelte';
  import { ALL_OF_GLYPH, joinAllOfNames } from '../../presenters/allOfJoin.js';
  import { isAllOfOption } from '../../../utils/ingredientOptionLeaves.js';
  import KindAdder from './KindAdder.svelte';
  import ChoiceGroupIngredient from './ChoiceGroupIngredient.svelte';
  import { allOfPartKinds, fromValue, subjectName, toValue } from './pickerRowKinds.js';
  import { isChoiceGroup, rangeProblems } from '../../../utils/choiceGroupShape.js';
  import { announceAfterFocusMove } from '../util/announceAfterFocus.js';
  import { createPendingFocus } from '../util/pendingFocus.js';
  import ChoiceGroupAwardHeader from './ChoiceGroupAwardHeader.svelte';
  import PickerRowRangeCell from './PickerRowRangeCell.svelte';
  import {
    chooserOf,
    convertToGroup,
    keepingRange,
    withAllOfRowAt,
    withAlternative,
    withRange,
    withoutAlternative,
  } from './resultGroupEdits.js';
  import { resultAllOfActions } from './resultAllOfActions.js';
  import {
    rangeProblemText,
    resultAmountInvalid,
    resultPartInvalid,
    uniqueRowKeys,
  } from './resultRows.js';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  let {
    group = {},
    // The consume side's offer on the ingredient side, a result set's on the result side.
    offer = { kinds: ['component'], readonlyKinds: [], catalogue: {} },
    // A tag row's new-tag footer, `PickerRow`'s `onCreate(kind, name)` and `createTemplates`; `null` draws none.
    onCreate = null,
    createTemplates = {},
    // What the `Any one of` pill's note says, the one place a Tool's repair set words the shape
    // apart. Empty falls through to the recipe editor's copy, so every other site is unchanged.
    anyOneOfHint = '',
    // The bare row's `or…` tooltip; empty keeps the ingredient side's.
    orHint = '',
    // The box adder's word and accessible name; empty keeps `Alternative`.
    addAlternativeLabel = '',
    // The caller's own word per kind, for every row and the adder's menu.
    kindLabels = {},
    // The result-side form, and whether its rows are rewards, which open bodies and convert.
    side = 'ingredient',
    reward = false,
    // A recipe result's draft-id mint, `() => id`; the mapped form and ingredient side mint none.
    mintId = null,
    // A snippet `(option, index)` drawn beneath each ingredient-side row; absent, nothing is drawn.
    optionDetail = null,
    // A snippet `(index)` drawn last in each member's `PickerRow` card, the published `memberDetail`
    // slot, hosted per member position; it draws on both sides, and absent, nothing is drawn.
    memberDetail = null,
    // Unpublished: whether a member row offers `and`, which makes it an All-of Alternative, and
    // `announce(message)`, which speaks into the editor's polite region.
    allowAllOf = false,
    announce = null,
    // Unpublished: the component that draws an All-of option.
    allOfBox = null,
    // Unpublished: a snippet `(entry, update)` drawn right after each row's name field, flat, member
    // or All-of part, and `hiddenResultOf(entry, update)`, a result's `{ name, hint, onChange }` or
    // `null`; `update(nextEntry)` replaces that entry. Absent, nothing is drawn.
    subjectControls = null,
    hiddenResultOf = null,
    onChange = () => {},
    onRemove = () => {},
  } = $props();

  // The mapped form's members are row values already; the recipe forms map their records.
  const mapped = $derived(Array.isArray(group?.members));
  const listKey = $derived(mapped ? 'members' : 'alternatives');
  const valueOf = (entry) => (mapped ? entry : toValue(entry));
  const written = (entry, value) => keepingRange(entry, mapped ? value : fromValue(entry, value));
  const blankOf = (kind) => ({ kind, id: '', tags: [], tagMatch: 'any', quantity: 1 });
  const withEntries = (entries) => ({ ...group, [listKey]: entries });

  const { kinds, readonlyKinds, catalogue, labels, rowTarget, choices } = $derived(offer);
  const partKinds = $derived(allOfPartKinds(kinds));
  const allOfBoxed = $derived(Boolean(allOfBox) && !mapped);

  // The result side's kind menu heading, shared by the bare row's `or…` and the box's adder.
  const menuHeading = $derived(
    localizeOr('FABRICATE.Admin.Manager.Recipe.AddAnAlternative', 'Add an alternative')
  );

  // The ingredient side's and the award header's edits, each handed on whole.
  const changeIngredient = (next) => onChange(next);
  const removeIngredient = () => onRemove();
  const changeSettings = (next) => onChange(next);

  // Choosing a kind appends a member carrying its kind and no value, and focus moves to its name
  // field once the caller hands that entry back; a removed member's moves to the member taking
  // its place, else the one before. `part` addresses a row inside the All-of at `at`, and
  // `message` is said once focus has moved. The next group that does not hold the request disarms
  // it, so a refused write never moves focus.
  let root = $state(null);
  const pendingFocus = createPendingFocus();
  const NAME_FIELD = '[data-recipe-option-search], [data-recipe-add-tag]';
  const FIRST_CONTROL = 'button:not([disabled]), input:not([disabled])';
  const OPTION_NODES = ':scope > .manager-recipe-result-group-members > [data-recipe-option]';
  const focusOn = (request) => pendingFocus.arm({ selector: NAME_FIELD, ...request });

  // Whether `entries` holds the request: an All-of with a row at `part`, else `entry` at `at`, by
  // its id where it carries one (a recipe member), else by its subject (a mapped member).
  function holds(entries, { at, part, entry }) {
    const arrived = entries[at];
    if (!arrived) return false;
    if (part != null) return isAllOfOption(arrived) && arrived.allOf.length > part;
    if (!mapped && entry.id) return arrived.id === entry.id;
    const [now, then] = [valueOf(arrived), valueOf(entry)];
    return now.kind === then.kind && now.id === then.id && String(now.tags) === String(then.tags);
  }

  // The result side's box: a recipe's choice group, or any mapped group.
  const boxed = $derived(mapped || isChoiceGroup(group));
  const members = $derived(boxed ? group[listKey] : []);
  // A recipe's alternatives key by their own minted id, a repeat taking a suffix. A mapped member's
  // `id` names its subject, which its own edits set and clear, so mapped rows key by a held list
  // instead: one key per position, kept in step with the group's own append and remove, so a row
  // survives its own edit and a sibling's removal. A caller handing back a list of another length
  // keeps the leading keys and mints for the rest.
  let heldKeys = [];
  let nextKey = 0;
  let pendingKeys = null;
  const mintKey = () => `member-${nextKey++}`;
  const memberKeys = $derived.by(() => {
    if (!mapped) return uniqueRowKeys(members);
    const count = members.length;
    if (heldKeys.length !== count) {
      const arrived = pendingKeys?.length === count ? pendingKeys : heldKeys;
      heldKeys = Array.from({ length: count }, (_, i) => arrived[i] ?? mintKey());
    }
    pendingKeys = null;
    return heldKeys;
  });

  // Runs once per group the caller hands back.
  $effect(() => {
    const entries = members;
    pendingFocus.settle((request) => holds(entries, request), moveFocus);
  });

  function moveFocus({ at, part, selector, message }) {
    announceAfterFocusMove(
      () => {
        const option = root?.querySelectorAll(OPTION_NODES)[at];
        const row =
          part == null ? option : option?.querySelectorAll('[data-recipe-all-of-part]')[part];
        const control = row?.querySelector(selector);
        control?.focus();
        return control && control.ownerDocument.activeElement === control ? control : null;
      },
      (focused) => focused && message && announce?.(message)
    );
  }

  const rolled = $derived(chooserOf(group) === 'rolled');
  // The ladder's problems as of the last committed bound: a bound being typed keeps the ones
  // stated before it, so a half-typed number does not flash an overlap.
  let held = $state(null);
  const problems = $derived(held ?? (rolled ? rangeProblems(members) : []));
  // An alternative is named as its row names itself: its subject, else its kind's word, and an
  // All-of, never read through `toValue`, as its rows' names joined in `form`, a tag row by its tags.
  const nameOf = (entry, form = 'visible') =>
    isAllOfOption(entry)
      ? joinAllOfNames(entry.allOf.map(partName), localizeOr, form)
      : subjectName(valueOf(entry), catalogue, localizeOr, kindLabels);
  const partName = (row) => valueOf(row).tags?.join(', ') || nameOf(row);

  const problemText = (problem) =>
    rangeProblemText(problem, localizeOr, (index) => nameOf(members[index]));

  // The bare row's `or…` keeps its id as the group's, so this instance and its focus survive.
  function convert(kind) {
    const next = convertToGroup(group, kind, mintId(), mintId());
    focusOn({ at: 1, entry: next.alternatives[1] });
    onChange(next);
  }

  // The box with a blank member of `kind` appended, focus armed on its name field.
  function withMemberOf(kind) {
    const next = mapped
      ? withEntries([...members, blankOf(kind)])
      : withAlternative(group, kind, mintId());
    if (mapped) pendingKeys = [...memberKeys, mintKey()];
    focusOn({ at: members.length, entry: next[listKey][members.length] });
    return next;
  }

  // The box adder's kind.
  function addAlternative(kind) {
    onChange(withMemberOf(kind));
  }

  function updateMember(index, next) {
    onChange(withEntries(members.map((m, i) => (i === index ? next : m))));
  }

  // A result row's own edit: a member's, kept in the box with its range, or the bare row's.
  function changeResult(index, entry, value) {
    if (index < 0) onChange(fromValue(entry, value));
    else onChange(withEntries(members.map((m, i) => (i === index ? written(entry, value) : m))));
  }

  // A recipe group of one left unwraps and a mapped one stays a group; focus moves to the member in
  // the removed one's place, else the one before; none left, or the bare row's remove, drops it.
  function removeMember(index) {
    if (index < 0) {
      onRemove();
      return;
    }
    const rest = members.filter((_, i) => i !== index);
    if (mapped) pendingKeys = memberKeys.filter((_, i) => i !== index);
    const next = mapped ? rest.length > 0 && withEntries(rest) : withoutAlternative(group, index);
    const kept = next && next[listKey];
    if (Array.isArray(kept)) {
      const at = Math.min(index, kept.length - 1);
      focusOn({ at, entry: kept[at], selector: FIRST_CONTROL });
    }
    if (next) onChange(next);
    else onRemove();
  }

  const allOf = resultAllOfActions({
    group: () => group,
    mintId: () => mintId(),
    translate: localizeOr,
    nameOf,
    first: FIRST_CONTROL,
  });
  // An All-of edit's next group, its focus request armed.
  const armed = ({ next, focus }) => (focusOn(focus), next);

  function convertMember(index, kind) {
    onChange(armed(allOf.convert(index, kind)));
  }

  function appendRow(index, kind) {
    onChange(armed(allOf.append(index, kind)));
  }

  function changeRow(index, rowIndex, part, value) {
    onChange(withAllOfRowAt(group, index, rowIndex, fromValue(part, value)));
  }

  function removeRow(index, rowIndex) {
    onChange(armed(allOf.removeRow(index, rowIndex)));
  }

  function ungroupMember(index) {
    onChange(armed(allOf.ungroup(index)));
  }
</script>

<!-- A rolled member's range cell, named by its spoken name. -->
{#snippet rangeCell(entry, index)}
  <PickerRowRangeCell
    range={entry?.selectionRange}
    name={nameOf(entry, 'spoken')}
    problem={problemText(problems[index])}
    onChange={(range) => {
      held ??= problems;
      updateMember(index, withRange(entry, range));
    }}
    onCommit={() => (held = null)}
  />
{/snippet}

<!-- One result row: the bare row its set lists, or a member of the box (`index` from 0); an All-of
     member is the caller's box, or the chip, keeping its range cell either way. -->
{#snippet resultRow(entry, index)}
  {@const member = index >= 0}
  {#snippet rangeTrailing()}{@render rangeCell(entry, index)}{/snippet}
  {#snippet subject(update)}{@render subjectControls(entry, update)}{/snippet}
  {#snippet memberHost()}{#key index}<div class="manager-recipe-member-detail">
        {@render memberDetail(index)}
      </div>{/key}{/snippet}
  {#if isAllOfOption(entry) && allOfBoxed}
    {@render resultAllOf(entry, index, rangeTrailing)}
  {:else if isAllOfOption(entry)}
    <div class="manager-recipe-all-of-member" data-recipe-option data-recipe-result-member>
      {@render allOfRow(entry, index)}
      {#if rolled}{@render rangeTrailing()}{/if}
    </div>
  {:else}
    <PickerRow
      value={valueOf(entry)}
      {kinds}
      {catalogue}
      {readonlyKinds}
      {kindLabels}
      {labels}
      removeTarget={rowTarget && !member ? rowTarget(entry) : ''}
      rollable
      {reward}
      clearable={false}
      removeHook={member ? 'result-alternative' : 'result-item'}
      invalid={resultAmountInvalid(entry, localizeOr)}
      class={reward ? 'is-result is-reward' : 'is-result'}
      data-recipe-result-member={member ? '' : undefined}
      data-recipe-result-item={member ? undefined : ''}
      allowAny={(reward || choices === true) && !member}
      allowAllOf={member && allowAllOf && !mapped && !rolled}
      {menuHeading}
      menuHint={localizeOr(
        'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.ConvertHint',
        'Offer another reward in place of this one.'
      )}
      trailing={member && rolled ? rangeTrailing : null}
      detail={member && memberDetail ? memberHost : null}
      subjectControls={subjectControls ? subject : null}
      subjectUpdate={(next) => changeResult(index, next, valueOf(next))}
      hiddenOf={hiddenResultOf ? (update) => hiddenResultOf(entry, update) : null}
      onSelect={(kind) => (member ? convertMember(index, kind) : convert(kind))}
      onChange={(value) => changeResult(index, entry, value)}
      onRemove={() => removeMember(index)}
    />
  {/if}
{/snippet}

<!-- An All-of member drawn by the caller's box: its rows offer neither convert control, and a
     rolled group's range cell sits in its header. -->
{#snippet resultAllOf(entry, index, range)}
  {#snippet row(part, rowIndex, empty, captionId)}
    {#snippet partSubject(update)}{@render subjectControls(part, update)}{/snippet}
    <PickerRow
      subjectControls={subjectControls ? partSubject : null}
      subjectUpdate={(next) => changeRow(index, rowIndex, next, valueOf(next))}
      hiddenOf={hiddenResultOf ? (update) => hiddenResultOf(part, update) : null}
      value={valueOf(part)}
      kinds={partKinds}
      {catalogue}
      {readonlyKinds}
      {kindLabels}
      rollable
      {reward}
      clearable={false}
      removeHook="result-alternative"
      invalid={resultPartInvalid(part, localizeOr, empty, captionId)}
      class={reward ? 'is-result is-reward' : 'is-result'}
      onChange={(value) => changeRow(index, rowIndex, part, value)}
      onRemove={() => removeRow(index, rowIndex)}
    />
  {/snippet}
  {@const AllOfBox = allOfBox}
  {@const n = index + 1}
  <AllOfBox
    parts={entry.allOf}
    position={n}
    side="result"
    validationTarget={group?.id ? `result-choice-${group.id}-option-${n}` : undefined}
    label={localizeOr(
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultGroupLabel',
      'Option {n}: all of {count} results',
      { n, count: entry.allOf.length }
    )}
    hint={localizeOr('FABRICATE.Admin.Manager.Recipe.AllOf.ResultHint', 'awarded together')}
    kinds={allowAllOf ? partKinds : []}
    adderLabel={localizeOr('FABRICATE.Admin.Manager.Recipe.ResultAdder', 'Result')}
    adderName={localizeOr(
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultAdderNamed',
      'Add a result to option {n}',
      { n }
    )}
    adderHeading={localizeOr(
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultAdderHeading',
      'Awarded together'
    )}
    {row}
    headerTrailing={rolled ? range : null}
    onAppend={(kind) => appendRow(index, kind)}
    onUngroup={() => ungroupMember(index)}
    onRemove={() => removeMember(index)}
  />
{/snippet}

<!-- The box's one adder, over the kind menu the bare row's `or…` opens. -->
{#snippet alternativeAdder()}
  <div class="manager-recipe-requirement-adds">
    <KindAdder
      {kinds}
      label={addAlternativeLabel ||
        localizeOr('FABRICATE.Admin.Manager.Recipe.AlternativeAdder', 'Alternative')}
      ariaLabel={addAlternativeLabel || menuHeading}
      {kindLabels}
      heading={menuHeading}
      hook="alternative"
      triggerHook="alternative"
      menuClass="manager-recipe-or-menu"
      size="28"
      onTint
      onAdd={addAlternative}
    />
  </div>
{/snippet}

<!-- The read-only row of an All-of member without the box, removable and nothing else. -->
{#snippet allOfRow(entry, index)}
  {@const name = nameOf(entry)}
  <Chip
    tone="neutral"
    density="row"
    icon={ALL_OF_GLYPH}
    truncate
    title={name}
    removable
    removeLabel={localizeOr('FABRICATE.Admin.Manager.Recipe.RemoveNamed', 'Remove {name}', {
      name,
    })}
    onRemove={() => removeMember(index)}
    data-recipe-all-of-row
  >
    {name}
  </Chip>
{/snippet}

{#if side === 'result' && !boxed}
  {@render resultRow(group, -1)}
{:else if side === 'result'}
  <div
    bind:this={root}
    class="fabricate-choice-group manager-recipe-ingredient-requirement has-alternatives is-result-group"
    data-recipe-result-group={group.id || ''}
  >
    <ChoiceGroupAwardHeader {group} onChange={changeSettings} />
    <div class="manager-recipe-ingredient-requirement-options manager-recipe-result-group-members">
      {#each members as entry, index (memberKeys[index])}
        {@render resultRow(entry, index)}
      {/each}
    </div>
    {@render alternativeAdder()}
  </div>
{:else}
  <ChoiceGroupIngredient
    {group}
    {offer}
    {onCreate}
    {createTemplates}
    {anyOneOfHint}
    {orHint}
    {addAlternativeLabel}
    {kindLabels}
    {optionDetail}
    {memberDetail}
    {allowAllOf}
    {announce}
    {allOfBox}
    {subjectControls}
    onChange={changeIngredient}
    onRemove={removeIngredient}
  />
{/if}
