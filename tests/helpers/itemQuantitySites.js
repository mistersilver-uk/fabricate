/**
 * Every call site of the item stack-quantity accessors in `src/`, checked against live source by
 * `tests/item-stack-quantity.test.js`.
 */
export const ITEM_QUANTITY_SITES = [
  // { site, file, accessor, sites, absentDefault, anchors }
  {
    site: 'componentStacking.awardedQuantityOf',
    file: 'src/systems/componentStacking.js',
    accessor: 'readStackQuantity',
    sites: 1,
    anchors: ['return readStackQuantity(item);'],
  },
  {
    site: 'runHistoryEvidence.sourceItemQuantity stored source read',
    file: 'src/systems/runHistoryEvidence.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    absentDefault: null,
    anchors: ['readStoredStackQuantity(source, { path, absentDefault: null })'],
  },
  {
    site: 'runHistoryEvidence.writeItemAward increment write',
    file: 'src/systems/runHistoryEvidence.js',
    accessor: 'updateStackQuantity',
    sites: 1,
    anchors: ['updateStackQuantity(existing, before + quantity, path, { throwOnRefusal: true })'],
  },
  {
    site: 'runHistoryEvidence.writeItemAwards batched increment payload',
    file: 'src/systems/runHistoryEvidence.js',
    accessor: 'stackQuantityUpdate',
    sites: 1,
    anchors: ['stackQuantityUpdate(target.existing, before + target.quantity, path)'],
  },
  {
    site: 'runHistoryEvidence.sourceItemQuantity presence before caller default',
    file: 'src/systems/runHistoryEvidence.js',
    accessor: 'hasStackQuantity',
    sites: 1,
    anchors: ['hasStackQuantity(source, path)'],
  },
  {
    site: 'salvagePipeline.selectedQuantityItems + salvage totalAvailable',
    file: 'src/systems/salvagePipeline.js',
    accessor: 'readStackQuantity',
    sites: 2,
    // Neither is a delete-on-underrun site: the salvage consume's capacity read lives in
    // `pooledAllocation.planFirstFitDrain`, whose default capacity is `readStackQuantity`.
    anchors: ['remaining -= readStackQuantity(item)', 'sum + readStackQuantity(item)'],
  },
  {
    site: 'companionPooledTagAllocation stack remainder read',
    file: 'src/systems/companionPooledTagAllocation.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    site: 'CraftingEngine award creation stackability probe',
    file: 'src/systems/CraftingEngine.js',
    accessor: 'hasStackQuantity',
    sites: 1,
    anchors: ['hasStackQuantity(itemData) || !sourceItem'],
  },
  {
    site: 'CraftingEngine versioned alchemy validation',
    file: 'src/systems/CraftingEngine.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    absentDefault: 1,
    anchors: ['readStoredStackQuantity(item, { absentDefault: 1 }) < count'],
  },
  {
    // The DELETE half of the boundary below. It reads the present-item accessor: the consumption
    // plan counted this document with `readStackQuantity`, so a stack stored at `0` was planned as
    // one unit and must settle as one unit.
    site: 'runHistoryEvidence.confirmItemConsumption whole-document delete delta',
    file: 'src/systems/runHistoryEvidence.js',
    accessor: 'readStackQuantity',
    sites: 1,
    anchors: ['const whole = readStackQuantity(planned._source ?? planned, path);'],
  },
  {
    site: 'runHistoryEvidence.confirmItemConsumption shared decrement write',
    file: 'src/systems/runHistoryEvidence.js',
    accessor: 'updateStackQuantity',
    sites: 1,
    deleteSites: 1,
    anchors: ['updateStackQuantity(item, before - quantity, path, { throwOnRefusal: true })'],
  },
  {
    site: 'Run journal option candidate held quantity',
    file: 'src/ui/presenters/runJournalOptionPresentation.js',
    accessor: 'readStackQuantity',
    sites: 1,
    anchors: ['const held = readStackQuantity(item);'],
  },
  {
    site: 'RollResultBox award row quantity',
    accessor: 'readStackQuantity',
    sites: 1,
    file: 'src/ui/svelte/apps/crafting/detail/RollResultBox.svelte',
  },
  {
    site: 'CraftingEngine._restoreComponentItem + award creation (payload writes)',
    file: 'src/systems/CraftingEngine.js',
    accessor: 'setStackQuantity',
    sites: 2,
    anchors: ['setStackQuantity(itemData, qty);', 'setStackQuantity(itemData, amount);'],
  },
  {
    // The four re-derived held totals the display states report: a group's own `have`, one
    // option choice's isolated `have`, one held stack row's, and a band part stack's.
    site: 'recipeDisplayStates have counts',
    file: 'src/systems/recipeDisplayStates.js',
    accessor: 'readStackQuantity',
    sites: 4,
    // One probe for all three: the third sits in an object key, which no probe can parse alone.
    anchors: ['readStackQuantity(item)'],
  },
  {
    site: 'InventoryListingBuilder owned counts',
    file: 'src/ui/presenters/InventoryListingBuilder.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    // The snapshot's per-system tallies.
    site: 'inventorySnapshot component/tag tallies',
    file: 'src/systems/inventorySnapshot.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    // Bulk destroy removes whole stacks, so the pre-delete capture has to read the stack count
    // through the configured accessor — `unitsDeleted` is derived from it.
    site: 'BulkDestroyService pre-delete capture',
    file: 'src/systems/BulkDestroyService.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    // A brew's start refuses a submission claiming more units than the stack stores.
    site: 'alchemyStartSelection stale-submission guard',
    file: 'src/systems/alchemyStartSelection.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    absentDefault: 1,
  },
  {
    site: 'AlchemyListingBuilder held counts',
    file: 'src/ui/presenters/AlchemyListingBuilder.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    site: 'ingredientLedger.seedRemaining (ledger seed)',
    file: 'src/models/ingredientLedger.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    site: 'essenceResolver multiplyByQuantity',
    file: 'src/utils/essenceResolver.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    site: 'alchemySubmissions unit expansion (keeps its own Math.trunc)',
    file: 'src/utils/alchemySubmissions.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    site: 'knowledgeSnapshot owned copies',
    file: 'src/systems/knowledgeSnapshot.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    site: 'sourceUuid.findStackableMatch (stackability probe)',
    file: 'src/utils/sourceUuid.js',
    accessor: 'hasStackQuantity',
    sites: 1,
  },
  {
    site: 'gatheringResultCreation award stackability probe',
    file: 'src/gatheringResultCreation.js',
    accessor: 'hasStackQuantity',
    sites: 1,
    anchors: ['hasStackQuantity(itemData) || Boolean(award.result.quantity)'],
  },
  {
    site: 'gatheringResultCreation new-award payload write',
    file: 'src/gatheringResultCreation.js',
    accessor: 'setStackQuantity',
    sites: 1,
    anchors: ['setStackQuantity(target.itemData, target.quantity)'],
  },
  {
    site: 'toolBreakageRuntime replacement payload write',
    file: 'src/toolBreakageRuntime.js',
    accessor: 'setStackQuantity',
    sites: 1,
  },
  {
    site: 'groupReturnWriter re-created material payload write',
    file: 'src/systems/groupCheck/groupReturnWriter.js',
    accessor: 'setStackQuantity',
    sites: 1,
    anchors: ['setStackQuantity(itemData, quantity);'],
  },
  {
    site: 'companionComponentAward payload stackability probe',
    file: 'src/systems/companionComponentAward.js',
    accessor: 'hasStackQuantity',
    sites: 1,
    anchors: ['hasStackQuantity(itemData, quantityPath) || !sourceItem'],
  },
  {
    site: 'companionComponentAward payload quantity write',
    file: 'src/systems/companionComponentAward.js',
    accessor: 'setStackQuantity',
    sites: 1,
    anchors: ['setStackQuantity(itemData, quantity, quantityPath)'],
  },
  {
    site: 'companionComponentAward WRITTEN-VALUE test on the payload',
    file: 'src/systems/companionComponentAward.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    absentDefault: 1,
    // The award refuses `multiUnitUnsupported` when this read does not answer the quantity
    // just written, which is what a presence test cannot see: a GM who configures the PARENT
    // of the count leaves `hasStackQuantity` answering true while the write no-ops.
    anchors: [
      'readStoredStackQuantity(itemData, { absentDefault: 1, path: quantityPath }) !== quantity',
    ],
  },
  {
    site: 'companionComponentAward stack-target base read',
    file: 'src/systems/companionComponentAward.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    // A missing stack base creates a separate document rather than inventing a count.
    absentDefault: null,
    anchors: ['readStoredStackQuantity(target, { absentDefault: null, path: quantityPath })'],
  },
  {
    // The effect-path landing proof on a CREATED item's `_source`: absent reads as
    // one, exactly as the payload check above admits a source item with no count field.
    site: 'companionComponentAward created-item landing proof',
    file: 'src/systems/companionComponentAward.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    absentDefault: 1,
    anchors: [
      'readStoredStackQuantity(document?._source, { absentDefault: 1, path: quantityPath })',
    ],
  },
  {
    // The update PAYLOAD, so the effect path can carry its marker in the same write.
    site: 'companionComponentAward stack write',
    file: 'src/systems/companionComponentAward.js',
    accessor: 'stackQuantityUpdate',
    sites: 1,
    anchors: ['stackQuantityUpdate(target, before + quantity, quantityPath)'],
  },
  {
    // The pooled holdings READ counts a party's carry with the reader the pooled CONSUME's drain
    // spends: `pooledAllocation.js` uses `readStackQuantity` and says the choice is no parameter.
    site: 'companionPooledHoldings pooled component count',
    file: 'src/systems/companionPooledHoldings.js',
    accessor: 'readStackQuantity',
    sites: 1,
  },
  {
    // The pooled holdings consume batches its writes per actor, so it needs the update PAYLOAD
    // rather than the live-document writer every other decrement site uses.
    site: 'companionPooledConsumption batched reduction and its rollback',
    file: 'src/systems/companionPooledConsumption.js',
    accessor: 'stackQuantityUpdate',
    sites: 2,
    anchors: [
      'stackQuantityUpdate(take.item, take.remainingQuantity)',
      'stackQuantityUpdate(take.item, take.available)',
    ],
  },
  {
    // The drift check compares a live stack with the plan the same reader allocated from.
    site: 'companionPooledConsumption drift check',
    file: 'src/systems/companionPooledConsumption.js',
    accessor: 'readStackQuantity',
    sites: 1,
    anchors: ['readStackQuantity(held) === take.available'],
  },
  {
    // The quantity Foundry saved: an unreadable one stays unknown, so it can never match the plan.
    site: 'companionPooledConsumption saved remainder',
    file: 'src/systems/companionPooledConsumption.js',
    accessor: 'readStoredStackQuantity',
    sites: 1,
    absentDefault: null,
    anchors: ['readStoredStackQuantity(source, { absentDefault: null })'],
  },
];
