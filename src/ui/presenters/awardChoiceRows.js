/**
 * The award face's rows: an owed choice as one `award` slot of `RequirementChooser`,
 * its alternatives as tiles with caller-formatted pips, an unclaimable one disabled with its reason
 * and, under up to N, every unpicked tile disabled once the ceiling is picked.
 */
import { arrayOrEmpty as list } from '../../utils/scalars.js';

import { ALL_OF_GLYPH, allOfName, allOfSpokenName, creditWithAmount } from './allOfLabel.js';
import { RESULT_KIND_GLYPHS } from './resultKindGlyphs.js';

/** Whole literal keys, so the lang-key guard sees every reason a tile can state. */
const UNCLAIMABLE_KEYS = Object.freeze({
  alreadyKnown: 'FABRICATE.App.Journal.AwardChoice.Unclaimable.alreadyKnown',
  recipeMissing: 'FABRICATE.App.Journal.AwardChoice.Unclaimable.recipeMissing',
  knowledgeNotObservable: 'FABRICATE.App.Journal.AwardChoice.Unclaimable.knowledgeNotObservable',
  componentMissing: 'FABRICATE.App.Journal.AwardChoice.Unclaimable.componentMissing',
  currencyDisabled: 'FABRICATE.App.Journal.AwardChoice.Unclaimable.currencyDisabled',
  unitMissing: 'FABRICATE.App.Journal.AwardChoice.Unclaimable.unitMissing',
});
const UNCLAIMABLE_OTHER = 'FABRICATE.App.Journal.AwardChoice.Unclaimable.other';

/** The sentence an unclaimable alternative's tile states, naming it, for any blocker the settle
 *  can name. */
export const unclaimableText = (reason, name, localize) =>
  localize(UNCLAIMABLE_KEYS[reason] ?? UNCLAIMABLE_OTHER, { name });

/** A tile's pip: a component's amount or its expression, a credit's amount, a recipe none, and an
 *  All-of Alternative how many rewards it awards. */
export function awardPip(alternative, localize) {
  if (alternative?.kind === 'allOf') {
    return localize('FABRICATE.Labels.AllOfRewards', { count: list(alternative.rows).length });
  }
  if (alternative?.kind === 'knowledge') return '';
  if (alternative?.kind === 'currency') return String(alternative.amountText ?? '');
  return alternative?.quantityFormula || `×${alternative?.quantity ?? 1}`;
}

/** An alternative, or one row of an All-of, named with the amount its pip draws. */
const withAmount = (entry, localize) => {
  const amount = awardPip(entry, localize);
  return entry.kind === 'currency'
    ? creditWithAmount(entry.name, amount)
    : `${entry.name} ${amount}`.trim();
};

/** The picks by name and amount, an All-of as each of its rows, as the claimed notice lists them. */
export const claimedNames = (choice, picks, localize) =>
  list(choice?.alternatives)
    .flatMap((alternative) => {
      if (!picks.includes(alternative.id)) return [];
      return alternative.kind === 'allOf' ? list(alternative.rows) : [alternative];
    })
    .map((entry) => withAmount(entry, localize));

/** An All-of's rows each with its amount, joined visibly for its title and spoken for its label. */
function allOfNames(alternative, localize) {
  const parts = list(alternative.rows).map((row) => withAmount(row, localize));
  return { title: allOfName(parts), spoken: allOfSpokenName(parts) };
}

/** The ids of the alternatives a player may pick now. */
export const claimableIds = (choice) =>
  list(choice?.alternatives)
    .filter((alternative) => !alternative.unclaimable)
    .map((alternative) => alternative.id);

/**
 * `picks` after pressing `alternativeId`: under any one of the press moves the pick; under up to
 * N it toggles, and a press past the ceiling or on an unclaimable tile changes nothing.
 */
export function nextAwardPicks(choice, picks, alternativeId) {
  if (!claimableIds(choice).includes(alternativeId)) return picks;
  if (choice.awardStrategy === 'anyOne') return [alternativeId];
  if (picks.includes(alternativeId)) return picks.filter((id) => id !== alternativeId);
  return picks.length >= choice.ceiling ? picks : [...picks, alternativeId];
}

/** The Well's kicker: one reward, or up to N with a rolled N stated as its roll. */
export function awardKicker(choice, localize) {
  if (choice.awardStrategy === 'anyOne')
    return localize('FABRICATE.App.Journal.AwardChoice.ChooseOne');
  const { formula } = choice.countRoll ?? {};
  if (!formula)
    return localize('FABRICATE.App.Journal.AwardChoice.ChooseUpTo', { count: choice.ceiling });
  return localize('FABRICATE.App.Journal.AwardChoice.ChooseUpToRolled', {
    count: choice.ceiling,
    rolled: choice.count,
    formula,
  });
}

/** What confirming claims: the one pick by name, the count, or a settle with nothing to claim. */
export function confirmLabel(choice, picks, localize) {
  if (claimableIds(choice).length === 0)
    return localize('FABRICATE.App.Journal.AwardChoice.Forfeit');
  if (picks.length === 0) return localize('FABRICATE.App.Journal.AwardChoice.ClaimNone');
  if (picks.length > 1)
    return localize('FABRICATE.App.Journal.AwardChoice.ClaimMany', { count: picks.length });
  const picked = list(choice.alternatives).find((alternative) => alternative.id === picks[0]);
  return localize('FABRICATE.App.Journal.AwardChoice.ClaimOne', { name: picked?.name ?? '' });
}

/** Whether confirming would send a settle the command can accept. */
export function canConfirm(choice, picks) {
  return claimableIds(choice).length === 0 ? picks.length === 0 : picks.length > 0;
}

const tileIcon = (kind) => RESULT_KIND_GLYPHS[kind] ?? 'fas fa-box';

/** One owed choice as `RequirementChooser`'s `award` slot under the picks the caller holds. */
export function awardSlot(choice, picks, localize) {
  const atCeiling = choice.awardStrategy === 'upTo' && picks.length >= choice.ceiling;
  const alternatives = list(choice.alternatives).map((alternative) => {
    const pip = awardPip(alternative, localize);
    const selected = picks.includes(alternative.id);
    // A recipe draws no pip, so its accessible name states the kind instead.
    const amount =
      alternative.kind === 'knowledge'
        ? localize('FABRICATE.App.Journal.AwardChoice.RecipeAmount')
        : pip;
    const allOf = alternative.kind === 'allOf' ? allOfNames(alternative, localize) : null;
    const spoken = allOf?.spoken ?? alternative.name;
    return {
      id: alternative.id,
      name: alternative.name,
      label: amount
        ? localize('FABRICATE.App.Journal.AwardChoice.TileLabel', { name: spoken, amount })
        : spoken,
      art: alternative.img ?? '',
      icon: alternative.kind === 'allOf' ? ALL_OF_GLYPH : tileIcon(alternative.kind),
      pip,
      selected,
      disabled: Boolean(alternative.unclaimable) || (atCeiling && !selected),
      // An All-of names the row that blocks it.
      reading: alternative.unclaimable
        ? unclaimableText(
            alternative.unclaimable,
            alternative.blockingName ?? alternative.name,
            localize
          )
        : '',
      wrapperProps: {
        'data-award-alternative': alternative.id,
        ...(allOf && { title: allOf.title }),
      },
    };
  });
  return {
    key: `award-${choice.stepIndex}-${choice.choiceId}`,
    slotId: choice.choiceId,
    kind: 'award',
    name: awardKicker(choice, localize),
    status: atCeiling
      ? localize('FABRICATE.App.Journal.AwardChoice.Ceiling', {
          picked: picks.length,
          count: choice.ceiling,
        })
      : '',
    alternatives,
  };
}
