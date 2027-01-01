/**
 * The whole-system normalizer: the whitelist rebuild behind
 * `CraftingSystemManager._normalizeSystem`, which injects both Valid Id Bases as `basis`. Internal
 * to that aggregate, so only the manager imports it.
 */
import { deriveToolSourceFromComponents } from '../../migration/migrateToolsToFirstClass.js';
import { normalizeCategoryIconMap } from '../../utils/categoryIcons.js';
import { isExportVersion } from '../../utils/exportVersion.js';
import { normalizeCategoryTree } from '../categoryTree.js';
import { normalizeCharacterPrerequisiteList } from '../characterPrerequisites.js';
import { normalizeGatheringRealmSettings } from '../gatheringRealms.js';
import { normalizeModifierLibrary } from '../modifierLibrary.js';
import { RESOLUTION_MODES, resolveResolutionModeAlias } from '../resolutionModeAvailability.js';

import { normalizeComponent } from './components.js';
import {
  normalizeCraftingCheck,
  normalizeGatheringCraftingCheck,
  normalizeSalvageCraftingCheck,
} from './craftingCheck.js';
import { looksLikeDocumentUuid, normalizeEssenceDefinitions } from './essences.js';
import { iterativeLibraryEntry } from './iterativeLibrary.js';
import { normalizeRecipeItemDefinitions } from './recipeItems.js';
import { salvageNormalizationContext } from './salvage.js';
import {
  normalizeAlchemyConfig,
  normalizeFeatures,
  normalizeRecipeVisibility,
  normalizeRequirements,
  normalizeStringList,
  normalizeTeaserConfig,
  normalizeVisibilityMode,
} from './systemFields.js';
import { normalizeTool } from './tools.js';

/**
 * The basis an omitted `basis` answers: every half unknown (`null`), so no id is pruned, though
 * both category vocabularies emit `[]`.
 */
const unknownCharacterLibraryBasis = () => ({ prerequisiteIds: null, modifierIds: null });
const unknownScopeBasis = () => ({
  componentIds: null,
  essenceIds: null,
  toolIds: null,
  componentCategories: null,
  recipeCategories: null,
});

/** The names an icon map may carry: `general` plus the vocabulary for a known basis, or the map's
 * own keys for an unknown one, so keys are still normalized while nothing is pruned. */
function _iconAllowance(icons, vocabulary) {
  if (vocabulary !== null) return ['general', ...vocabulary];
  return icons && typeof icons === 'object' && !Array.isArray(icons) ? Object.keys(icons) : [];
}

/** A known mode or legacy alias, else `simple`; selectability is not the normalizer's concern. */
function _normalizeResolutionMode(raw) {
  const mode = resolveResolutionModeAlias(raw);
  return RESOLUTION_MODES.includes(mode) ? mode : 'simple';
}

/** Tool-breakage authority, absence-preserving since 1.30.0 so the world
 * half of `resolveToolBreakageAuthority` is reachable; every stored value is authored. */
function _normalizeToolBreakageAuthority(raw) {
  return ['toolSpecific', 'checkDriven'].includes(raw?.authority)
    ? { toolBreakage: { authority: raw.authority } }
    : {};
}

function normalizeSystemComponents(system, validEssenceIds, salvageContext) {
  const rawManagedItems = Array.isArray(system.components) // ratchet-exempt(world-scope): writer
    ? system.components // ratchet-exempt(world-scope): writer
    : Array.isArray(system.managedItems)
      ? system.managedItems
      : system.items;
  return Array.isArray(rawManagedItems)
    ? rawManagedItems.map((i) =>
        normalizeComponent(i, {
          validEssenceIds,
          salvageResolutionMode: salvageContext.salvageResolutionMode,
          salvageSimpleCheckHasFormula: salvageContext.salvageSimpleCheckHasFormula,
        })
      )
    : [];
}

/** First-class Tools: a component-linked tool derives source refs and snapshot from
 * its component, after component normalization, so it matches owned items by source. */
function normalizeSystemTools(system, items, itemById, validToolPrerequisiteIds) {
  const normalizedTools = Array.isArray(system.tools) // ratchet-exempt(world-scope): writer
    ? system.tools.map((t) => normalizeTool(t, { validPrerequisiteIds: validToolPrerequisiteIds })) // ratchet-exempt(world-scope): writer
    : [];
  for (const normalizedTool of normalizedTools) {
    if (deriveToolSourceFromComponents(normalizedTool, items) && !normalizedTool.description) {
      normalizedTool.description = itemById.get(normalizedTool.componentId)?.description || '';
    }
  }
  return normalizedTools;
}

/** Each essence definition's source link, resolved against the normalized components. */
function linkEssenceSources(essenceDefinitions, itemIds, itemById, scopeBasis) {
  return essenceDefinitions.map((def) => {
    const sourceComponentId =
      def.sourceComponentId ||
      def.associatedSystemItemId ||
      (itemIds.has(def.sourceItemUuid) ? def.sourceItemUuid : null);
    const sourceComponent = sourceComponentId ? itemById.get(sourceComponentId) || null : null;
    // A source component absent from `items` nulls the uuid only under a known basis; otherwise
    // the id may name a component this client cannot see, and nulling would persist a deletion.
    const sourceItemUuid = sourceComponentId
      ? sourceComponent?.originItemUuid ||
        sourceComponent?.registeredItemUuid ||
        (scopeBasis.componentIds === null && looksLikeDocumentUuid(def.sourceItemUuid)
          ? def.sourceItemUuid
          : null)
      : looksLikeDocumentUuid(def.sourceItemUuid)
        ? def.sourceItemUuid
        : null;
    return {
      ...def,
      sourceComponentId,
      sourceItemUuid,
      associatedSystemItemId: sourceComponentId, // transitional alias kept in sync
    };
  });
}

/** A system picture path: the trimmed string, or `null` when absent, blank or not a string. */
export function normalizeSystemImg(raw) {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function systemAuthoringFields(system, parts) {
  const { systemId, features, resolvedEssenceDefinitions, recipeItemDefinitions } = parts;
  return {
    id: systemId,
    name: system.name || 'New Crafting System',
    description: system.description || '',
    // Absence-preserving: a blank or non-string picture persists no key.
    ...(normalizeSystemImg(system.img) && { img: normalizeSystemImg(system.img) }),
    // Absence-preserving with no default: an absent or invalid value persists no key.
    ...(isExportVersion(system.exportVersion) && { exportVersion: system.exportVersion }),
    enabled: system.enabled !== false,
    resolutionMode: _normalizeResolutionMode(system.resolutionMode),
    features,
    itemTags: normalizeStringList(system.itemTags ?? system.tags),
    // The flat system visibility enum; `recipeVisibility` stays for its residual
    // `knowledge.learn.dragDropEnabled`.
    visibilityMode: normalizeVisibilityMode(system.visibilityMode),
    recipeVisibility: normalizeRecipeVisibility(system.recipeVisibility),
    requirements: normalizeRequirements(system.requirements),
    essenceDefinitions: resolvedEssenceDefinitions,
    recipeItemDefinitions,
    // Which basis resolves book membership: monotonic, an OR over the persisted
    // value, so emptying the last array never flips it back.
    membershipResolvesByRecipeIds:
      system.membershipResolvesByRecipeIds === true ||
      recipeItemDefinitions.some((def) => Array.isArray(def.recipeIds) && def.recipeIds.length > 0),
    // A surviving legacy copy is carried through until the migration removes it.
    ...(parts.legacyModifiers.length > 0 && { modifiers: parts.legacyModifiers }),
  };
}

function systemCheckFields(system, { validCatalogueIds, salvageResolutionMode }) {
  return {
    craftingCheck: normalizeCraftingCheck(system.craftingCheck, validCatalogueIds),
    salvageResolutionMode,
    ..._normalizeToolBreakageAuthority(system.toolBreakage),
    salvageCraftingCheck: normalizeSalvageCraftingCheck(
      system.salvageCraftingCheck,
      validCatalogueIds
    ),
    gatheringCraftingCheck: normalizeGatheringCraftingCheck(
      system.gatheringCraftingCheck,
      validCatalogueIds
    ),
    alchemy: normalizeAlchemyConfig(system.alchemy ?? system.cauldron, system.resolutionMode),
    teaserConfig: normalizeTeaserConfig(system.teaserConfig),
  };
}

function systemLibraryFields(system, parts) {
  const { scopeBasis, features, resolvedEssenceDefinitions, legacyCharacterPrerequisites } = parts;
  return {
    // The component category vocabulary, never merged with recipe `categories`.
    componentCategories: scopeBasis.componentCategories ?? [],
    // Per-category icons, each map pruned against its own vocabulary basis.
    categoryIcons: normalizeCategoryIconMap(
      system.categoryIcons,
      _iconAllowance(system.categoryIcons, scopeBasis.recipeCategories)
    ),
    componentCategoryIcons: normalizeCategoryIconMap(
      system.componentCategoryIcons,
      _iconAllowance(system.componentCategoryIcons, scopeBasis.componentCategories)
    ),
    // Each category tree, pruned against its own vocabulary basis like the icon maps.
    categoryTree: normalizeCategoryTree(system.categoryTree, scopeBasis.recipeCategories),
    componentCategoryTree: normalizeCategoryTree(
      system.componentCategoryTree,
      scopeBasis.componentCategories
    ),
    // Transitional aliases for existing UI code paths
    categories: scopeBasis.recipeCategories ?? [],
    tags: normalizeStringList(system.tags ?? system.itemTags),
    essences: resolvedEssenceDefinitions.map((def) => def.id),
    enableTags: true,
    enableEssences: features.essences === true,
    enableCategories: true,
    enableMultiStepRecipes: features.multiStepRecipes === true,
    components: parts.items,
    tools: parts.normalizedTools,
    ...(legacyCharacterPrerequisites.length > 0 && {
      characterPrerequisites: legacyCharacterPrerequisites,
    }),
    // Participation only: omitting `gatheringRealms` removes the stale per-system
    // copy, so the 1.27.0 migration must run before any system save.
    gatheringRealmSettings: normalizeGatheringRealmSettings(
      system.gatheringRealmSettings ?? system.gatheringRegionSettings
    ),
    // Kept, inert, under every mode; absent unless authored.
    ...iterativeLibraryEntry(system.iterative),
  };
}

/**
 * Normalize one stored crafting system. `basis.characterLibraryBasis(system)` and
 * `basis.scopeBasis(system)` answer the Valid Id Bases at their original call positions; an
 * omitted `basis` is unknown throughout, never an empty Set.
 */
export function normalizeSystem(system = {}, basis) {
  const systemId = system.id || foundry.utils.randomID();
  const features = normalizeFeatures(system);
  const essenceDefinitions = normalizeEssenceDefinitions(
    system.essenceDefinitions ?? system.essences // ratchet-exempt(world-scope): writer
  );
  const recipeItemDefinitions = normalizeRecipeItemDefinitions(
    system.recipeItemDefinitions ?? system.recipeItems
  );
  // Prerequisites normalize before Tools, against the world-scope library basis.
  const characterLibraryBasis = basis?.characterLibraryBasis ?? unknownCharacterLibraryBasis;
  const { prerequisiteIds: validToolPrerequisiteIds, modifierIds: validCatalogueIds } =
    characterLibraryBasis(system);
  const legacyModifiers = normalizeModifierLibrary(system.modifiers);
  const legacyCharacterPrerequisites = normalizeCharacterPrerequisiteList(
    system.characterPrerequisites,
    () => foundry.utils.randomID()
  );
  // The world-scope basis is judged on the raw system with its essence half taken
  // from the already-normalized definitions.
  const scopeBasis = (basis?.scopeBasis ?? unknownScopeBasis)({ ...system, essenceDefinitions });
  const salvageContext = salvageNormalizationContext(system);
  const items = normalizeSystemComponents(system, scopeBasis.essenceIds, salvageContext);
  const itemIds = new Set(items.map((i) => i.id));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const normalizedTools = normalizeSystemTools(system, items, itemById, validToolPrerequisiteIds);
  const resolvedEssenceDefinitions = linkEssenceSources(
    essenceDefinitions,
    itemIds,
    itemById,
    scopeBasis
  );

  return {
    ...systemAuthoringFields(system, {
      systemId,
      features,
      resolvedEssenceDefinitions,
      recipeItemDefinitions,
      legacyModifiers,
    }),
    ...systemCheckFields(system, {
      validCatalogueIds,
      salvageResolutionMode: salvageContext.salvageResolutionMode,
    }),
    ...systemLibraryFields(system, {
      scopeBasis,
      features,
      resolvedEssenceDefinitions,
      legacyCharacterPrerequisites,
      items,
      normalizedTools,
    }),
  };
}
