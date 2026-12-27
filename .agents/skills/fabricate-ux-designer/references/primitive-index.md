# Design-system primitive index

Navigational only: `openspec/specs/design-system/spec.md` decides, [design-system.md](design-system.md) holds the tokens and theming, and this index routes.
Find the need, build it with the primitive the row names, and read the row's `### Requirement:` heading in the spec before writing UI code; a need with no row is a gap to raise with the driver, never a licence to hand-roll a look-alike.
Near-neighbour pairs (Well vs Card, InfoStrip vs Callout vs Notice, Chip vs Kicker vs IconChip, Segmented vs OptionCards vs Toggle, ListRow vs DataTable vs TreeTable, LinkField vs DropTarget) follow the spec's "Near-neighbour primitives are routed by a stated rule" requirement.
Token roles name `--fab-*` families: ground is the fill, ink the text, edge the border and rung a height from the published ladders; a primitive marked target is specified in the library but not yet shipped.

## Actions

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A labelled verb | `<Button>` | `src/ui/svelte/components/Button.svelte` | `role` neutral/primary/ghost/danger/dashed/warning/info/accent/urgent/confirm, `size` rung 24/26/28/30/38, default 34, `icon`, `busy`, `unavailable`, `pressed`, `aria-haspopup`/`aria-controls` | Every interactive primitive declares its full state set |
| An icon-only verb | `<IconButton>` | `src/ui/svelte/components/IconButton.svelte` | `role` neutral/primary/ghost/danger/ghost-danger, `size` rung 20/22/24/26/28, default 34, `ariaLabel`, `tooltip`, `unavailable` | An icon button shows its name under pointer and keyboard focus alike |
| A destructive verb that arms, then confirms, or an inline confirm row with a sentence, a keep control and a `field` slot | `<ArmedDangerButton>` | `src/ui/svelte/components/ArmedDangerButton.svelte` | `armed`, idle/armed/busy label and icon, `size` default, 38 or 28, `tone`, `keepLabel`, `consequence`, `field`, `onArm`/`onDisarm`/`onConfirm`; published through `api.ui` | Every interactive primitive declares its full state set |
| The overflow verbs of a row or card | `<Menu>` | `src/ui/svelte/components/ActionMenu.svelte` | `items`, `align` end/start, `trigger` snippet, `heading`, `onSelect` | The overflow action menu is a primitive of its own, and never a mode of the picker |

## Inputs and pickers

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A text or number box | `<Field>` | `src/ui/svelte/components/Field.svelte` | `size` rung 26/28/30/34/38, `face` sans/serif/mono, `type`, `align`, `invalid`, `readOnly` (dashed face, a glyph in it in the quiet ink) | Geometry comes from the published ladders |
| A one-of-N dropdown, searchable, a two-level tree or with a create row | `<Select>` | `src/ui/svelte/components/Select.svelte` | `size` form/inline/toolbar, `icon` (the trigger's glyph), `options` with `icon`, `level` 0/1 and `group` headings, `placeholder`, `mono`, `invalid`, `showSearch`, `filteredCountTemplate`, `matchHint`, `createTemplate` with `onCreate` | Every select renders the app’s own option list |
| A typed query that narrows a list | `<Search>` | `src/ui/svelte/components/SearchField.svelte` | `density` default/compact/toolbar/inline, `countLabel`, `countSpokenLabel` (the count said in full beside a short visible one), `icon` | Near-neighbour primitives are routed by a stated rule |
| A typed query that picks one record | `<Typeahead>` | `src/ui/svelte/components/Typeahead.svelte` | `source` or `options`, `onChoose`, `allowFree`, `density`, `listMaxHeight` | A picker announces the panel it opens, and a look-alike is adjudicated rather than converted |
| A bounded number, or a chance on a track | `<Stepper>` `<ChanceSlider>` | `src/ui/svelte/components/Stepper.svelte` `src/ui/svelte/components/ChanceSlider.svelte` | Stepper: `size` 26/34, `density`, `orientation`, `min`/`max`/`step`, `allowUnset`, `format` signed (a true minus on negatives)/unlimited, danger edge when invalid; ChanceSlider: a number field before a range track, `resolveColor` ink, `signed` (fill from zero, a zero tick, a leading +), `valueText` | A stepper's rungs keep every pointer target at 24px |
| A span of time in calendar units | `<DurationField>` | `src/ui/svelte/components/DurationField.svelte` | `value` breakdown or `null`, `units` (core's five by default, `weeks` opt-in), `layout` inline/popover, `unitLabels`, `emptyLabel`, `onChange`; surface-soft unit cards, the shared popover's surface; published through `api.ui` | A duration is edited through DurationField |
| A tick box | `<Checkbox>` | `src/ui/svelte/components/SelectionCheckbox.svelte` | `tone` default/success, `density` compact/default/comfortable, `indeterminate`, `wrapper` label/contents | The selection checkbox is the one checkbox, labelled where its caller asks |
| An on/off state | `<Toggle>` | `src/ui/svelte/components/StatusToggle.svelte` | `as` button/indicator/checkbox, `semantics` pressed/switch, `on`, `unavailable` | Near-neighbour primitives are routed by a stated rule |
| A choice between two to four named things | `<Segmented>` | `src/ui/svelte/components/SegmentedControl.svelte` | localized `options`, `tone`, `density`, `surface` default/panel, `size` 34, `iconOnly`, `fill` | SegmentedControl takes already-localized option labels |
| The same choice when each side needs a sentence | `<OptionCards>` | `src/ui/svelte/components/RadioCardGroup.svelte` | `layout` row/stacked, `columns`, `activation` automatic/manual, `legend`, `disabledOptions`, `multiple` with `max`, `capReason` and `countTemplate` | Near-neighbour primitives are routed by a stated rule |
| A searchable pick from a catalogue | `<SearchPopover>` (target) | `src/ui/svelte/components/SearchablePopover.svelte` | `options` or `source`, `multiple`, `as` list/grid, `optionGroups`, trigger props | A picker announces the panel it opens, and a look-alike is adjudicated rather than converted |
| Membership of a bounded set | `<SetPicker>` | `src/ui/svelte/components/SetPicker.svelte` | `commit` staged/choose, `doneLabel`/`chosenTemplate` (choose footer), `matchMeta`, `maxTokens`, `moreTemplate`, `removeTemplate`, `source`, `addLabel`, `addPlacement` start/end, accent add affordance; published without `source` | Set membership is edited through a bounded, staged picker |
| A tint chosen from a trigger | `<TintPicker>` | `src/ui/svelte/components/TintPicker.svelte` | `colorToken`, `allowCustom`, `allowNone`, `layout` popover/inline | Token foundations are the only source of colour, space and elevation |
| An inline row of tint swatches, or one square that opens them | `<TintSwatches>` | `src/ui/svelte/components/TintSwatches.svelte` | `tints` as bare `--fab-tag-*` keys, `labels`, `form` strip/button, `noneLabel`, accent ring on the checked swatch | Every interactive primitive declares its full state set |
| Identity art picked as a picture | `<ArtPicker>` | `src/ui/svelte/components/ArtPicker.svelte` | `art`, `onPick`/`onClear`, `locked`, bg-2 ground, border-strong edge | Art that is an identity is picked as a picture |
| A linked Foundry document | `<LinkField>` | `src/ui/svelte/components/ItemDropZone.svelte` | `state` linked/missing/empty, `documentType` one name or an array, `compact`, `onDrop`/`onCopy`/`onUnlink`/`onRelink`, extra `actions` with `onAction`; published through `api.ui` | The Foundry contract binds every primitive |
| A drop that starts an action: create, import or choose | `<DropTarget>` | `src/ui/svelte/components/DropTarget.svelte` | `layout` banner/stack, `rejected`, `disabled`, `onDrop`/`onActiveChange`, dashed border-strong edge, solid accent edge while over | A drop that starts an action lands on a drop target |
| A roll-data formula | `<ExprInput>` | `src/ui/svelte/components/RollDataExpressionInput.svelte` | `tokens`, `ariaLabel`, `resolve`, `unresolvedLabel`, mono face, no box of its own; published through `api.ui` without `resolve` | Every interactive primitive declares its full state set |
| Spans or thresholds along a number line | `<RangeBar>` | `src/ui/svelte/components/ThresholdBandStrip.svelte` | `binding` relative/fixed/simple/start, `markers`, `ticks`, `readonly`, band-strip fill and ink | Geometry comes from the published ladders |

## Marks and labels

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A record's read-only state or a tag | `<Chip>` | `src/ui/svelte/components/Chip.svelte` | thirteen `tone`s, `emphasis` outlined/lit/bare/solid/dashed, `density` default/row/list/action/tag-run/inspector/header, `tint`/`swatch` tag keys | Near-neighbour primitives are routed by a stated rule |
| A one-line caption under a control | `<Caption>` | `src/ui/svelte/components/Caption.svelte` | `text`, `id` for the control's `aria-describedby`, an optional decorative `icon` before the text in the tone's ink, 10.5px muted ink, `tone` danger (`--fab-danger-text`, for a message about its own control) or warning (`--fab-warning-text`, for a consequence the user may accept); published through `api.ui` | A control caption is one muted line the control describes itself by |
| An uppercase micro-label | `<Kicker>` | `src/ui/svelte/components/Kicker.svelte` | `size` default/8/9, `tone` default/accent, `as` p/span/h3, muted ink | A kicker's size is a closed axis whose ink never changes |
| A kicker with a hint beside it | `<KickerHeading>` | `src/ui/svelte/components/KickerHeading.svelte` | `label`, `hint`, `tone` forwarded to the Kicker, rest spread on the row or the bare Kicker, no `class`, a bare Kicker with no hint; hint 10.5px/1.5 in the first of muted and secondary that clears 4.5:1; published through `api.ui` | A kicker with a hint beside it renders through KickerHeading |
| A record's art or glyph tile | `<IconChip>` | `src/ui/svelte/components/Medallion.svelte` | `size` rung, `tone`, `ink`, `tint` recolours the glyph only, bg-3 ground, glyph fallback | Geometry comes from the published ladders |
| An actor's portrait | `<Avatar>` | `src/ui/svelte/components/Avatar.svelte` | `shape` round/square from the caller, `size`, `tint`, initials fallback | Geometry comes from the published ladders |
| A labelled figure | `<StatBox>` | `src/ui/svelte/components/StatBox.svelte` | `layout` default/start, `frame` box/none, `tone` default/info/success/danger, one-line `note`, bg-1 ground, serif value | A stat box's layout is a closed axis and its note is one optional line |
| An essence and its quantity | `<EssenceChip>` | `src/ui/svelte/apps/manager/components/EssenceChip.svelte` | `essence`, `quantity`, `showName`, `density`, mono numerals | The primitive set is a closed, versioned vocabulary |
| The world clock reading | `<WorldClockChip>` | `src/ui/svelte/components/WorldClockChip.svelte` | `value`, `label`, `icon`, `tone` info/warning, info-text ink, mono value; published through `api.ui` | Compact Journal geometry is owned by the existing primitives |
| A value against a maximum | `<Meter>` | `src/ui/svelte/components/Meter.svelte` | `value`/`max`, toned `segments`, `marks`, `valueText`, accent fill | Naming, announcement and hit targets are component obligations |
| Ordered bands of a distribution | `<BandedBar>` | `src/ui/svelte/components/BandedBar.svelte` | `rows`, `direction` ascending/descending, `density` default/compact | Naming, announcement and hit targets are component obligations |
| Progress through stages as bars | `<StageBars>` | `src/ui/svelte/components/StageBars.svelte` | `stages`, `currentIndex`, `gap` default/tight, `track` default/thin, `numbered` | Naming, announcement and hit targets are component obligations |
| A position along named tiers | `<TierTrack>` | `src/ui/svelte/components/TierTrack.svelte` | `tiers`, `currentIndex`, `direction`, `layout` row/column/bar, `progress` 0-100 for the current tier's FillBar, accent/success/danger marks | A position along an ordered set of named tiers renders through TierTrack |

## Containers and notices

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A bordered content box | `<Card>` | `src/ui/svelte/components/InspectorCard.svelte` | `tone` default/warning/success/accent/info, `flush`, `fill`, `footer`, `title`, `ariaLabel` (no visible title), `chips` beside the title, `divided` rules between the body's children, `leading`/`trailing`, `headingLevel` 1-6 (default 3) | The card draws one box and its callers only place it |
| A nested box inside a card | `<Well>` | `src/ui/svelte/components/Well.svelte` | `tone` warning/success/accent/info on its soft ground, bg-1/bg-2 ground, `label`, `flush` | A well is the one container level below a card |
| A card whose whole head opens its body | `<Disclosure>` | `src/ui/svelte/components/Disclosure.svelte` | `open`, `level` 2 to 6, `title`/`note` in the card's head type before any `head` content, `head`/`body` snippets, `onToggle` | A card whose whole head opens its body renders through Disclosure |
| A row's open-in-place chevron | `<RowDisclosure>` | `src/ui/svelte/components/RowDisclosure.svelte` | `expanded`, `controls`, `side` trailing/leading, muted ink | An ordered row opens in place to its editing body |
| A row whose whole identity opens its details | `<DetailsButton>` | `src/ui/svelte/components/DetailsButton.svelte` | `label`, `stretch` over the positioned row, `onclick`, `children` | A row whose whole identity opens its details renders through DetailsButton |
| A standing hint or hazard | `<Callout>` | `src/ui/svelte/components/Callout.svelte` | `tone` neutral/info/accent/warning/success/danger repaints edge, ground and ink only, glyph-led `items`, `icon` `null` for no leading glyph | Near-neighbour primitives are routed by a stated rule |
| A blocking or stacked message | `<Notice>` | `src/ui/svelte/components/Notice.svelte` | `tone` danger/warning/info/success/accent, `blocking`, `dismissable`, `action`, `secondAction` (a second button before the action, wrapping with it as one), each with an optional `ariaLabel` (containing its visible label) and `disabled` with `disabledReason` (focusable, described, calls nothing), `evidence` | One blocking notice, and non-blocking notices stack |
| Read-only facts above the cards they describe, or facts as list rows in a column | `<InfoStrip>` `<FactRow>` `<FactList>` | `src/ui/svelte/components/InfoStrip.svelte` `src/ui/svelte/components/FactRow.svelte` `src/ui/svelte/components/FactList.svelte` | InfoStrip: `label`, `facts`, `badge` drawn by the chip, `note`, `frame` box/none, bg-1 ground, mono values; FactRow: `icon` muted or `null`, `label` muted, `value` 500 mono or `children`, `danger`, `inline`, `keyed`, `prose`, rest spread; FactList: `children` at 2xs apart | Near-neighbour primitives are routed by a stated rule |
| A no-state message | `<Empty>` | `src/ui/svelte/components/EmptyState.svelte` | `compact`, `inline`, `field`, `fill` (centred, host height), `filtered`, `icon`, border-strong edge | The no-state panel draws its library specimen |
| A dialog or multi-step flow | `<Modal>` | `src/ui/svelte/components/Modal.svelte` | `size` sm/md/lg, `footerLayout` end/equal, `scrim` none/dim, `trapFocus`, bg-1 ground, shadow-lg | A multi-step flow inside the manager uses the shared modal |
| A panel anchored to a control | `<Popover>` | `src/ui/svelte/components/Popover.svelte` | `anchorId`, `placement` top/bottom start/end, `title`, bg-0 ground, shadow-lg | The Foundry contract binds every primitive |
| Validation issues | `<ValidationSummary>` | `src/ui/svelte/components/EditorValidationSurface.svelte` | `counts`, `groups` of rows `{ target, address, status, subject, text, viewLabel }`, `issuesFirst`, `countLabels`, `statusLabels`, `verbLabels`, `onSelectIssue(target, address)`; published through `api.ui` | Validation is one screen everywhere |

## Shell and navigation

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| The application title band | `<AppTitleBar>` | `src/ui/svelte/components/AppTitleBar.svelte` | `premiumInstalled`, `statusLabel` | The application shell renders through the shell primitives |
| The application's navigation | `<NavSidebar>` | `src/ui/svelte/components/NavSidebar.svelte` | `variant` icon/labelled, `items`, active item on surface-active with an accent-soft well | The application shell renders through the shell primitives |
| A page's breadcrumb, title and actions | `<PageHeader>` | `src/ui/svelte/components/PageHeader.svelte` | `breadcrumbs`, `kicker`, `title`, `subtitle`, `headingLevel` 1-6 (default 1, published 2), `identity`, `actions` at the 38px rung; published without `breadcrumbs` and `identity` | The application shell renders through the shell primitives |
| An editor's tab strip | `<TabBar>` | `src/ui/svelte/components/EditorTabs.svelte` | `tabs`, `activeTab`, `badges` (a mark with no readable text needs `name`), `annotated`, `danger`, `fill` (equal-share tabs across the container, truncating with a `title`), id stems; published through `api.ui` with its marks, descriptions and danger tone | A tab strip always keeps a tab stop, and names and describes a tab from its own entry |
| A labelled side-panel section | `<Rail>` | `src/ui/svelte/components/Rail.svelte` | `label` in muted ink, `children` | Near-neighbour primitives are routed by a stated rule |
| An inspector's frame and foot | `<InspectorPanel>` | `src/ui/svelte/apps/manager/InspectorPanel.svelte` | `children`, `foot` snippet, `footClass`, border edge | Screens are composed from published recipes |
| A browse screen's filter row | `<FilterBar>` | `src/ui/svelte/components/FilterBar.svelte` | `children`, `ariaLabel`, one bordered box the host insets; published through `api.ui` | The filter bar is a bordered box that every host insets |
| Paging a list | `<Pagination>` | `src/ui/svelte/components/Pagination.svelte` | `totalCount`/`pageSize`/`pageIndex`, `pageSizeOptions`, `density` default/compact, `ruled` (`false` drops the top rule), `edge` (a compact pager closing its frame at full width; published), `showPage` (a compact pager draws its page label between the arrows; published), `persistent`, `multiPageOnly` | Dense result rows and compact rail pagination retain their meaning |

## Lists and tables

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A record in a list | `<ListRow>` | `src/ui/svelte/components/ListRow.svelte` | `density` dense/default, `layout` row/card, `tone` neutral/positive/danger/accent, `markSize` 22 to 38, `frame` box/none, `onOpen`, `ariaLabel`, `trailing` | A player-facing selectable list item renders through ListRow |
| A list's list-or-grid arrangement | `<ViewToggle>` | `src/ui/svelte/components/ViewToggle.svelte` | `view` list/grid, `listLabel`/`gridLabel` | A list's arrangement switch renders through ViewToggle |
| Cross-references to other records | `<XrefList>` | `src/ui/svelte/components/XrefList.svelte` | `label`, `items`, `onOpen`, 22px record mark | A player-facing cross-reference list renders through XrefList |
| A list's own loading and error | `<ListState>` | `src/ui/svelte/components/ListState.svelte` | `loading`, `skeletonRows`, `density` default/dense, `error`, `retryLabel`/`onRetry`, bg-1 ground; published through `api.ui` | A browse list that loads separately from its view draws its loading and error through ListState |
| Columns compared across rows | `<DataTable>` | `src/ui/svelte/components/DataTable.svelte` | `columns` with `cell` text (or `{ text, chip, sub }`, a chip after the words and a muted second line; a column's `muted` inks the words quietly)/chip/figure/progress (up to three `FillBar`s, each with an optional `tag` chip before its label, then "+N more" or the `empty` text, `moreTemplate`)/identity (`{ label, sub, art, icon }`, a 28px `Avatar` or `Medallion`, still the row header's selection button)/actions (each action's optional `ariaLabel` names it, containing its visible label), `hideBelow` 480/640/900/1024 (never the row header or first column; the table then fills its box), `minWidth` (a floor on the col and cells the table scrolls to keep, shading the edge; none while hidden), `rows` with `data` and `tone`, `sort`/`sortLabels`, `page`/`perPage`, `selectedKey` (a row-header button with `aria-current`), `idStem`/`onCellAction`, `loading`/`error`/`empty` with an `action` (`{ label, icon }`) and `onEmptyAction`, `fill` (the box's height, a held header, pager and footer, a named scroll stop only while overflowing), `pagerPersistent`, `pagerShowPage` (a compact pager's page label), `headingHidden`; published | A table is used only where columns are compared |
| An outcome log | `<LogList>` | `src/ui/svelte/components/LogList.svelte` | required `ariaLabel`, `entries` (`sub`, outcome and `tag` beside the name, `chips` with `struck`, `details`, `hidden`, `icon`/`ink`, own `actions`), `selectedKey`, `onOpen`, `rowActions` + `onRowAction(key, actionId)` + `idStem` (28px row actions that never open the entry), `layout` cards/divided (flush rows ruled apart inside a caller's frame, the time at the far edge), bg-2 ground, danger edge on a failed entry; published through `api.ui` | Naming, announcement and hit targets are component obligations |
| Nested rows compared across columns | `<TreeTable>` | `src/ui/svelte/components/TreeTable.svelte` | `rows` with `parentId` (two levels), `locked`/`muted`/`sub`, `columns` (DataTable shape), `expandedIds`/`onToggle`, `selectedKey`/`onSelectRow`, `checkable`/`checkedIds`/`onCheck`, `childCountTemplate`, `lockedLabel`, `guides`, `search` snippet, `reorderable`/`onReorder`/`reparent`/`pinLocked` (grip and Alt+arrow moves, reported never applied), `filtered` (a flat match list); a `role="treegrid"` with one tab stop; published | A parent-and-child hierarchy compared down columns renders through TreeTable |
| A reorderable or expandable list | `<SortableList>` | `src/ui/svelte/components/SortableList.svelte` | `items`, `onReorder`, `numbered`, `removable`, `expandable`/`onToggle`, `gripLabel`/`removeLabel`/`announcementTemplate`, `row`/`body` snippets; published through `api.ui` with `row` and `body` item slots | An ordered row opens in place to its editing body |

## Selection and bulk

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A list's selection band | `<SelectionBar>` | `src/ui/svelte/apps/manager/BulkSelectionToolbar.svelte` | `pageSelectionState` all/some/none, `count`, `selectAllScope` results/shown, `trailingActions` | Screens are composed from published recipes |
| One edit applied to many records | `<BulkEditPanel>` | `src/ui/svelte/apps/manager/BulkEditPanelShell.svelte` | `heading`, `applyLabel`, `canApply`, `subjectCount`, `blocked`, `report`, accent-soft ground | A bulk staging inset carries a third state, because "unchecked" cannot mean two things |
| Staged per-row choices inside a bulk edit | `<BulkStagingInset>` | `src/ui/svelte/apps/manager/BulkStagingInset.svelte` | `kind`, `rows`, `onRow`/`onStep`, `query`, `page`, danger edge on a refused row | A bulk staging inset carries a third state, because "unchecked" cannot mean two things |

## Run and outcome

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A run's verbs | `<RunActionBar>` | `src/ui/svelte/components/RunActionBar.svelte` | `run`, `primary`, `begin`/`pause`/`resume`/`cancel`, `armed`, warning and success grounds | Run detail composes the specified run controls |
| A run's progress and blocker | `<RunProgress>` | `src/ui/svelte/components/RunProgress.svelte` | `stages`, `current`, `progress`, `blocker`, warning-text ink | Run detail composes the specified run controls |
| Stepping between a run's stages | `<StageNav>` | `src/ui/svelte/components/StageNav.svelte` | `stages`, `current`, `view`, `window`, `onView`, accent on the current stage | Run detail composes the specified run controls |
| One stage's body | `<StageCard>` | `src/ui/svelte/components/StageCard.svelte` | `stage`, `state`, `facts`, `io`, `presentation`, bg-2 ground, danger edge | Run detail composes the specified run controls |
| A requirement's slots | `<SlotRow>` | `src/ui/svelte/components/SlotRow.svelte` | `requirements`, `held`/`claimed`, `openSlot`, `locked` | Run detail composes the specified run controls |
| One slot | `<SlotTile>` | `src/ui/svelte/components/SlotTile.svelte` | `state`, `pip`/`pipKind`, `art`/`icon`/`tint`, `affordance`, bg-3 ground, danger/warning/accent edge | Run detail composes the specified run controls |
| The candidates for an open slot | `<ChoiceOptionList>` | `src/ui/svelte/components/ChoiceOptionList.svelte` | `options`, `needed`, `selectedId`, `held`/`claimed`, accent-soft selected ground | Run detail composes the specified run controls |
| A choice group's options shown at once | `<ChoiceBand>` | `src/ui/svelte/components/ChoiceBand.svelte` | `frames`, `chosenId`, `onChange`, `locked`, dashed accent edge, surface-active chosen ground, danger edge on a short frame | A choice group of component, currency or All-of options renders as a Choose one band |
| A player's item for each requirement | `<RequirementChooser>` | `src/ui/svelte/components/RequirementChooser.svelte` | `slots`, `openSlotId`, `readOnly`, `panel` snippet, surface-active open slot | A player chooses the item, not just the requirement |
| Essence allocated against thresholds | `<EssencePool>` | `src/ui/svelte/components/EssencePool.svelte` | `thresholds`, `allocation`, `onStep`, `capAtHeld`, `locked`, bg-1 ground | Run detail composes the specified run controls |
| Yield entries along a roll | `<YieldScale>` | `src/ui/svelte/components/YieldScale.svelte` | `entries`, `roll`/`rollModel`, `order`, accent edge on the reached entry | Run detail composes the specified run controls |
| Outcome tiers and the one reached | `<OutcomeLadder>` | `src/ui/svelte/components/OutcomeLadder.svelte` | `tiers`, `reachedId`, success/danger soft grounds, outcome-yield tint | Run detail composes the specified run controls |
| The dice of a success-counting roll | `<DiceTiles>` | `src/ui/svelte/components/DiceTiles.svelte` | `model`, `legend`, data-attribute hooks | The die tiles of a success-counting roll are one primitive |

## Rules and routing

| Need | Primitive | Path | Token roles and props | Read |
|---|---|---|---|---|
| A requirement or reward row | `<PickerRow>` | `src/ui/svelte/components/PickerRow.svelte` | `kinds` incl. a companion's `standing` (with `level`) and `activity`, `catalogue`, `amount` (`format: 'signed'`), `rollable`, `removable`, `reward`, `trailing`; published through `api.ui` | One requirement row serves both sides of a recipe |
| A row's amount or formula | `<PickerRowAmount>` | `src/ui/svelte/components/PickerRowAmount.svelte` | `amount`, `rollable`, `formula`, `readonly`, `invalid` | One requirement row serves both sides of a recipe |
| Adding a row of a chosen kind | `<KindAdder>` | `src/ui/svelte/components/KindAdder.svelte` | `kinds`, `label`, `heading`, `kindLabels`, `size` default or 28, `onAdd`; published through `api.ui` | One requirement row serves both sides of a recipe |
| A requirement or reward satisfied by any one of its members, on the ingredient or result side, over a recipe's records or a caller's mapped `group` | `<ChoiceGroup>` | `src/ui/svelte/components/ChoiceGroup.svelte` | `group` (its mapped form's `members` are `PickerRow` values), `side`, `offer` on both sides, `reward`, `onChange`/`onRemove`; published through `api.ui` | A result-side choice group states who chooses and how many it awards |
| One choice-group alternative whose rows are spent or awarded together, in the recipe editor | `<ChoiceGroupAllOf>` | `src/ui/svelte/components/ChoiceGroupAllOf.svelte` | `parts`, `row` snippet, `side`, `position`, `kinds`, `headerTrailing`, `onAppend`/`onUngroup`/`onRemove`; handed to `ChoiceGroup` as `allOfBox`, unpublished | Sets and groups are the container layer above the row |
| A condition and its effect, edited | `<RuleRow>` | `src/ui/svelte/components/RuleRow.svelte` | `schema`, `value`, `presets`, `collapsible` | Near-neighbour primitives are routed by a stated rule |
| A rule read back as a sentence | `<RuleSentence>` | `src/ui/svelte/components/RuleSentence.svelte` | `sentence` built from keys, `missingClauseKey` | Naming, announcement and hit targets are component obligations |
| A named set of rows | `<SetCard>` | `src/ui/svelte/components/SetCard.svelte` | `variant` default/reserved/bare, `tone` default/warning/success/danger, `surface` default/inset, `renameOn`, `actions` | Sets and groups are the container layer above the row |
| The sources that feed a set | `<RouteSources>` | `src/ui/svelte/components/RouteSources.svelte` | `sources`, `candidates`, `assigned`, `unreachable`, `onAssign`/`onRemove` | Sets and groups are the container layer above the row |
| Every route at a glance | `<RoutingOverview>` | `src/ui/svelte/components/RoutingOverview.svelte` | `rows`, `connectorLabel`, `defaultLabel`, `sharedLabel`, `rowAction` | Sets and groups are the container layer above the row |

## Screen recipes

Read "Screens are composed from published recipes" for the fixed order of each archetype.

- Browse: `<AppTitleBar>`, `<NavSidebar>`, `<PageHeader>` with at most one primary action, any blocking `<Notice>`, `<FilterBar>` holding `<SelectionBar>`, the list, then `<Pagination>`.
- Editor: `<PageHeader>` with back before save, `<TabBar>`, the notices, then each tab's `<Card>` stack beside an optional read-only `<InspectorPanel>`; `<ValidationSummary>` is the one validation screen everywhere.
- Player: the app rail, a browse column with `<Search>` and its filters, and a detail pane led by its identity header.
