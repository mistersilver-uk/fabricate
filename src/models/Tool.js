/**
 * A system library Tool for crafting, salvage and gathering; the field contract is `data-models`
 * "Tool", with `flags.fabricate.toolUsage` and `toolBroken` on items. The " (broken)" name suffix
 * is display-only and idempotent; the flag, never the name, disqualifies a tool.
 */
import { getFabricateFlag, setFabricateFlag } from '../config/flags.js';
import { isAllOfOption } from '../utils/ingredientOptionLeaves.js';
import { stringOnlyIdList as normalizeIdList } from '../utils/scalars.js';

import { IngredientGroup } from './IngredientGroup.js';

const BREAKAGE_MODES = new Set(['limitedUses', 'breakageChance', 'diceExpression']);
const ON_BREAK_MODES = new Set(['destroy', 'flagBroken', 'replaceWith']);
const PREREQUISITE_GATE_MODES = new Set(['bonus', 'usability']);
const REPLACEMENT_TARGET_TYPES = new Set(['component', 'item']);

function coerceMaxUses(value) {
  if ([null, undefined, ''].includes(value)) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function coerceBreakageChance(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function coerceThreshold(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function normalizeRequirement(input) {
  if (!input || typeof input !== 'object') return null;
  const formula = typeof input.formula === 'string' ? input.formula : '';
  return { formula };
}

function normalizePrerequisites(input) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    enabled: source.enabled === true,
    ids: normalizeIdList(source.ids),
    gateMode: PREREQUISITE_GATE_MODES.has(source.gateMode) ? source.gateMode : 'usability',
  };
}

function normalizeBonus(input) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    enabled: source.enabled === true,
    expression: typeof source.expression === 'string' ? source.expression.trim() : '',
  };
}

function normalizeBreakage(input) {
  if (input?.mode === 'immune') {
    return { mode: 'limitedUses', maxUses: null };
  }
  const mode = BREAKAGE_MODES.has(input?.mode) ? input.mode : 'limitedUses';
  const out = { mode };
  switch (mode) {
    case 'limitedUses': {
      out.maxUses = coerceMaxUses(input?.maxUses);

      break;
    }
    case 'breakageChance': {
      out.breakageChance = coerceBreakageChance(input?.breakageChance);

      break;
    }
    case 'diceExpression': {
      out.formula = typeof input?.formula === 'string' ? input.formula : '';
      out.threshold = coerceThreshold(input?.threshold);

      break;
    }
    // No default
  }
  return out;
}

function normalizeReplacementTarget(input) {
  if (!input || typeof input !== 'object') return null;
  if (!REPLACEMENT_TARGET_TYPES.has(input.type)) return null;
  const hasComponentId = typeof input.componentId === 'string' && !!input.componentId.trim();
  const hasItemUuid = typeof input.itemUuid === 'string' && !!input.itemUuid.trim();
  if (hasComponentId === hasItemUuid) return null;
  if (input.type === 'component') {
    return hasComponentId ? { type: 'component', componentId: input.componentId.trim() } : null;
  }
  return hasItemUuid ? { type: 'item', itemUuid: input.itemUuid.trim() } : null;
}

function normalizeOnBreak(input) {
  const mode = ON_BREAK_MODES.has(input?.mode) ? input.mode : 'destroy';
  const out = { mode };
  if (mode === 'replaceWith') {
    const legacyComponentId =
      typeof input?.replacementComponentId === 'string' ? input.replacementComponentId.trim() : '';
    out.replacementTarget =
      normalizeReplacementTarget(input?.replacementTarget) ||
      (legacyComponentId ? { type: 'component', componentId: legacyComponentId } : null);
  }
  return out;
}

function normalizeRepairRequirements(input) {
  if (!Array.isArray(input)) return [];
  return input.map((group) =>
    group instanceof IngredientGroup ? group : IngredientGroup.fromJSON(group)
  );
}

/** Stable identity of each Tool validation failure, independent of its message wording. */
export const TOOL_VALIDATION_CODES = Object.freeze({
  SOURCE_REQUIRED: 'SOURCE_REQUIRED',
  REQUIREMENT_FORMULA_REQUIRED: 'REQUIREMENT_FORMULA_REQUIRED',
  BREAKAGE_MAX_USES_INVALID: 'BREAKAGE_MAX_USES_INVALID',
  BREAKAGE_CHANCE_INVALID: 'BREAKAGE_CHANCE_INVALID',
  BREAKAGE_FORMULA_REQUIRED: 'BREAKAGE_FORMULA_REQUIRED',
  BREAKAGE_THRESHOLD_INVALID: 'BREAKAGE_THRESHOLD_INVALID',
  BREAKAGE_MODE_INVALID: 'BREAKAGE_MODE_INVALID',
  ON_BREAK_MODE_INVALID: 'ON_BREAK_MODE_INVALID',
  ON_BREAK_REPLACEMENT_REQUIRED: 'ON_BREAK_REPLACEMENT_REQUIRED',
  ON_BREAK_REPLACEMENT_SAME: 'ON_BREAK_REPLACEMENT_SAME',
  PREREQUISITES_REQUIRED: 'PREREQUISITES_REQUIRED',
  BONUS_EXPRESSION_REQUIRED: 'BONUS_EXPRESSION_REQUIRED',
  REPAIR_GROUP_INVALID: 'REPAIR_GROUP_INVALID',
  REPAIR_GROUP_ALL_OF: 'REPAIR_GROUP_ALL_OF',
});

function toolIssue(code, message, params = {}) {
  return { code, params, message };
}

function validateBreakage(breakage, add) {
  const C = TOOL_VALIDATION_CODES;
  if (!BREAKAGE_MODES.has(breakage.mode)) {
    add(
      C.BREAKAGE_MODE_INVALID,
      'breakage.mode must be one of limitedUses, breakageChance, or diceExpression'
    );
    return;
  }
  switch (breakage.mode) {
    case 'limitedUses': {
      if (
        breakage.maxUses !== null &&
        (!Number.isInteger(breakage.maxUses) || breakage.maxUses < 1)
      ) {
        add(C.BREAKAGE_MAX_USES_INVALID, 'breakage.maxUses must be null or a positive integer');
      }
      break;
    }
    case 'breakageChance': {
      const value = breakage.breakageChance;
      if (!Number.isInteger(value) || value < 0 || value > 100) {
        add(
          C.BREAKAGE_CHANCE_INVALID,
          'breakage.breakageChance must be an integer between 0 and 100'
        );
      }
      break;
    }
    case 'diceExpression': {
      if (!breakage.formula) {
        add(C.BREAKAGE_FORMULA_REQUIRED, 'breakage.formula is required for diceExpression mode');
      }
      if (!Number.isFinite(breakage.threshold)) {
        add(C.BREAKAGE_THRESHOLD_INVALID, 'breakage.threshold must be a finite number');
      }
      break;
    }
    // No default
  }
}

export class Tool {
  constructor(data = {}) {
    this.id = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : null;
    this.enabled = data.enabled !== false;
    this.componentId =
      typeof data.componentId === 'string' && data.componentId ? data.componentId : null;

    this.label = typeof data.label === 'string' ? data.label : '';

    this.name = typeof data.name === 'string' && data.name ? data.name : null;

    this.img = typeof data.img === 'string' && data.img ? data.img : null;

    this.description = typeof data.description === 'string' ? data.description : '';

    this.registeredItemUuid =
      typeof data.registeredItemUuid === 'string' && data.registeredItemUuid
        ? data.registeredItemUuid
        : null;

    this.originItemUuid =
      typeof data.originItemUuid === 'string' && data.originItemUuid ? data.originItemUuid : null;

    this.aliasItemUuids = Array.isArray(data.aliasItemUuids)
      ? [
          ...new Set(
            data.aliasItemUuids
              .filter((id) => typeof id === 'string')
              .map((id) => id.trim())
              .filter(Boolean)
          ),
        ]
      : [];

    this.requirement =
      data.requirement === null || data.requirement === undefined
        ? null
        : normalizeRequirement(data.requirement);

    this.prerequisites = normalizePrerequisites(data.prerequisites);

    this.bonus = normalizeBonus(data.bonus);

    this.breakage = normalizeBreakage(data.breakage);

    // Legacy `immune` was overloaded across both breakage authorities.
    this.checkBreakable = data.breakage?.mode === 'immune' ? false : data.checkBreakable !== false;

    this.onBreak = normalizeOnBreak(data.onBreak);

    this.repairRequirements = normalizeRepairRequirements(data.repairRequirements);
  }

  dispName(fallback = 'Untitled tool') {
    return this.label.trim() || this.name || fallback;
  }

  validate() {
    const issues = [];
    const C = TOOL_VALIDATION_CODES;
    const add = (code, message, params = {}) => {
      issues.push(toolIssue(code, message, params));
    };

    // Needs a `componentId` or its own source references, or it cannot be matched.
    const hasSourceRefs = !!(this.registeredItemUuid || this.originItemUuid);
    if (!this.componentId && !hasSourceRefs) {
      add(C.SOURCE_REQUIRED, 'a tool requires either a componentId or its own source references');
    }

    if (this.requirement && !this.requirement.formula) {
      add(C.REQUIREMENT_FORMULA_REQUIRED, 'requirement.formula is required');
    }

    validateBreakage(this.breakage, add);

    if (!ON_BREAK_MODES.has(this.onBreak.mode)) {
      add(
        C.ON_BREAK_MODE_INVALID,
        'onBreak.mode must be one of destroy, flagBroken, or replaceWith'
      );
    } else if (this.onBreak.mode === 'replaceWith') {
      const target = this.onBreak.replacementTarget;
      if (!target) {
        add(
          C.ON_BREAK_REPLACEMENT_REQUIRED,
          'onBreak.replacementTarget is required for replaceWith mode'
        );
      } else if (
        target.type === 'component' &&
        this.componentId &&
        target.componentId === this.componentId
      ) {
        // An item-sourced tool has no component id to collide with.
        add(
          C.ON_BREAK_REPLACEMENT_SAME,
          'onBreak.replacementTarget componentId must differ from componentId'
        );
      }
    }

    if (this.prerequisites.enabled && this.prerequisites.ids.length === 0) {
      add(
        C.PREREQUISITES_REQUIRED,
        'prerequisites.ids must include at least one shared prerequisite when enabled'
      );
    }
    if (this.bonus.enabled && !this.bonus.expression) {
      add(C.BONUS_EXPRESSION_REQUIRED, 'bonus.expression is required when bonus is enabled');
    }
    for (const [index, group] of this.repairRequirements.entries()) {
      if (group.options.some(isAllOfOption)) {
        add(C.REPAIR_GROUP_ALL_OF, `repairRequirements[${index}]: options must be ingredients`, {
          index,
        });
      }
      const result = group.validate({ requireComplete: true });
      if (!result.valid) {
        for (const error of result.errors) {
          add(C.REPAIR_GROUP_INVALID, `repairRequirements[${index}]: ${error}`, { index });
        }
      }
    }

    const errors = issues.map((issue) => issue.message);
    return { valid: errors.length === 0, errors, issues };
  }

  /** Only spec-defined fields. */
  toJSON() {
    return {
      ...(this.id && { id: this.id }),
      enabled: this.enabled,
      componentId: this.componentId,
      label: this.label,
      name: this.name,
      img: this.img,
      description: this.description,
      registeredItemUuid: this.registeredItemUuid,
      originItemUuid: this.originItemUuid,
      aliasItemUuids: [...this.aliasItemUuids],
      requirement: this.requirement ? { ...this.requirement } : null,
      prerequisites: { ...this.prerequisites, ids: [...this.prerequisites.ids] },
      bonus: { ...this.bonus },
      breakage: { ...this.breakage },
      checkBreakable: this.checkBreakable,
      onBreak: {
        ...this.onBreak,
        ...(this.onBreak.replacementTarget && {
          replacementTarget: { ...this.onBreak.replacementTarget },
        }),
      },
      repairRequirements: this.repairRequirements.map((group) => group.toJSON()),
    };
  }

  static fromJSON(data) {
    return new Tool(data);
  }

  /** Decide whether the tool breaks this attempt. */
  async evaluateBreakage({ actor, item, evaluateExpression, random } = {}) {
    const mode = this.breakage.mode;

    if (mode === 'limitedUses') {
      // The legacy `catalystItemUsage` flag keeps pre-0.6.0 catalyst wear.
      const usage = getFabricateFlag(item, 'toolUsage', null) ||
        getFabricateFlag(item, 'catalystItemUsage', null) || { timesUsed: 0 };
      const timesUsed = Number(usage?.timesUsed || 0);
      const maxUses = this.breakage.maxUses;
      const broken = maxUses !== null && Number.isFinite(maxUses) && timesUsed >= maxUses;
      return { broken, mode, evidence: { timesUsed, maxUses } };
    }

    if (mode === 'breakageChance') {
      const rng = typeof random === 'function' ? random : Math.random;
      const roll = rng() * 100;
      const broken = roll < this.breakage.breakageChance;
      return { broken, mode, evidence: { roll, breakageChance: this.breakage.breakageChance } };
    }

    if (mode === 'diceExpression') {
      let raw = null;
      if (typeof evaluateExpression === 'function') {
        raw = await evaluateExpression({
          expression: this.breakage.formula,
          actor,
          kind: 'toolBreakage',
        });
      }
      const numeric = raw === null || raw === undefined ? null : Number(raw);
      const finite = numeric !== null && Number.isFinite(numeric);
      const broken = finite && numeric < this.breakage.threshold;
      return {
        broken,
        mode,
        evidence: {
          formula: this.breakage.formula,
          threshold: this.breakage.threshold,
          result: finite ? numeric : null,
        },
      };
    }

    return { broken: false, mode, evidence: {} };
  }

  async applyUsage(item) {
    if (this.breakage.mode !== 'limitedUses') return;

    // The legacy `catalystItemUsage` seeds the first post-0.6.0 write.
    const current = getFabricateFlag(item, 'toolUsage', null) ||
      getFabricateFlag(item, 'catalystItemUsage', null) || { timesUsed: 0 };
    const timesUsed = Number(current?.timesUsed || 0) + 1;
    await setFabricateFlag(item, 'toolUsage', { timesUsed });
  }

  async applyBreakage({ item, actor, createReplacement } = {}) {
    const mode = this.onBreak.mode;

    if (mode === 'destroy') {
      if (item && typeof item.delete === 'function') {
        await item.delete();
      }
      return { action: 'destroyed' };
    }

    if (mode === 'flagBroken') {
      const wasBroken = getFabricateFlag(item, 'toolBroken', false);
      await setFabricateFlag(item, 'toolBroken', true);
      const suffix =
        globalThis.game?.i18n?.localize?.('FABRICATE.Tool.BrokenNameSuffix') || ' (broken)';
      if (
        typeof item?.update === 'function' &&
        typeof item?.name === 'string' &&
        item.name &&
        !wasBroken &&
        !item.name.endsWith(suffix)
      ) {
        await item.update({ name: `${item.name}${suffix}` });
      }
      return { action: 'flagged' };
    }

    if (mode === 'replaceWith') {
      const replacementTarget = this.onBreak.replacementTarget;
      if (!replacementTarget || typeof createReplacement !== 'function') {
        return { action: 'none' };
      }
      const created = await createReplacement({ actor, target: { ...replacementTarget } });
      const succeeded =
        created === true || created?.success === true || created?.documentName === 'Item';
      if (!succeeded) return { action: 'none' };
      if (item && typeof item.delete === 'function') await item.delete();
      return {
        action: 'replaced',
        replacementTarget: { ...replacementTarget },
        ...(replacementTarget.type === 'component' && {
          replacementComponentId: replacementTarget.componentId,
        }),
      };
    }

    return { action: 'none' };
  }
}

export const TOOL_BREAKAGE_MODES = [...BREAKAGE_MODES];
export const TOOL_ON_BREAK_MODES = [...ON_BREAK_MODES];
