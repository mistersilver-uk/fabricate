/**
 * What a d100 drop rule's opened body hands `GatheringModifierEditor`: the shell's shared readers,
 * and the drop-scoped writers bound to one rule in the editor's arity. Every value is read through
 * at call time, so the body follows the shell's state without holding any of its own.
 */
import {
  gatheringModifierDisplayValue,
  gatheringModifierValueClass,
  signedToOperatorValue,
} from '../gatheringDisplay.js';

/**
 * `modifiers` is the shell's modifier handlers, `gathering` its route model and `library` a thunk
 * of the system's Modifier Library. The character-modifier search term is shared with events.
 */
export function createDropModifierEditor({ modifiers, gathering, library = () => [] }) {
  const readers = Object.freeze({
    gatheringConditionAvailableOptions: (row, kind) =>
      modifiers.gatheringConditionAvailableOptions(row, kind),
    gatheringConditionLabel: (kind, id) => gathering.gatheringConditionLabel(kind, id),
    gatheringConditionModifierRows: (row, kind) =>
      modifiers.gatheringConditionModifierRows(row, kind),
    gatheringModifierCardHint: (kind, scope) => gathering.gatheringModifierCardHint(kind, scope),
    gatheringModifierCardTitle: (kind, scope) => gathering.gatheringModifierCardTitle(kind, scope),
    gatheringModifierDisplayValue,
    gatheringModifierKindIcon: (kind, id) => gathering.gatheringModifierKindIcon(kind, id),
    gatheringModifierValueClass,
    signedToOperatorValue,
    rowCharacterModifiers: (row) => modifiers.rowCharacterModifiers(row),
    characterModifierIconForRef: (ref) => modifiers.characterModifierIconForRef(ref),
    characterModifierIsCustomized: (ref) => modifiers.characterModifierIsCustomized(ref),
    characterModifierLabelForRef: (ref) => modifiers.characterModifierLabelForRef(ref),
    characterModifierLibraryEntry: (id) => modifiers.characterModifierLibraryEntry(id),
    characterModifierOperatorClass: (operator) =>
      modifiers.characterModifierOperatorClass(operator),
    modifierPickerSelection: (kind) => modifiers.gatheringDropModifierPickerSelection(kind),
    onSelectModifierPickerOption: (kind, value) =>
      modifiers.setGatheringDropModifierPickerSelection(kind, value),
  });

  return {
    readers,
    get suggestions() {
      return modifiers.characterModifierSearchSuggestions;
    },
    get characterModifierLibrary() {
      return library();
    },
    get searchTerm() {
      return modifiers.characterModifierSearchTerm;
    },
    set searchTerm(term) {
      modifiers.characterModifierSearchTerm = term;
    },
    /** The eight writers, each taking the rule's id first as the shell's handlers do. */
    forRow: (rowId) => ({
      onAddConditionModifier: (kind, conditionId) =>
        modifiers.addGatheringDropModifier(rowId, kind, conditionId),
      onUpdateConditionModifier: (kind, modifierId, value) =>
        modifiers.updateGatheringDropModifier(rowId, kind, modifierId, value),
      onConditionModifierKeydown: (kind, modifier, event) =>
        modifiers.onGatheringDropModifierKeydown(rowId, kind, modifier, event),
      onDeleteConditionModifier: (kind, modifierId) =>
        modifiers.deleteGatheringDropModifier(rowId, kind, modifierId),
      onPickCharacterModifier: (modifierId) =>
        modifiers.pickCharacterModifierForRow(rowId, modifierId),
      onUpdateCharacterModifier: (refId, patch) =>
        modifiers.onUpdateDropCharacterModifier(rowId, refId, patch),
      onDeleteCharacterModifier: (refId) => modifiers.onDeleteDropCharacterModifier(rowId, refId),
      onSetCharacterModifierOverride: (ref, enabled, libraryEntry) =>
        modifiers.setCharacterModifierOverrideEnabled(rowId, ref, enabled, libraryEntry),
    }),
  };
}
