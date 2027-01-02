/**
 * The Checks Studio's route-exit prompt. With nothing held back it is the store's own prompt.
 * With a setting held back because it was changed elsewhere (#3847) it names that setting, its
 * Save reads "Save the rest", and Keep editing is the default, so Enter loses nothing. It answers
 * `'save'`, `'discard'` or `'cancel'`, as the store's prompt does.
 */
import { localizeOr } from '../../../util/localizeOr.js';

import { checksClashLeaveContent } from './checksClashCopy.js';

const ACTIVITY_NAMES = Object.freeze({
  crafting: ['FABRICATE.Admin.Manager.Checks.Tabs.Crafting', 'crafting'],
  salvage: ['FABRICATE.Admin.Manager.Checks.Tabs.Salvage', 'salvage'],
  gathering: ['FABRICATE.Admin.Manager.Checks.Tabs.Gathering', 'gathering'],
});

export async function confirmChecksLeave({ store, services, activities, clash }) {
  const names = activities.map((activity) => localizeOr(...ACTIVITY_NAMES[activity]));
  const choose = services?.choiceDialog;
  if (!clash || typeof choose !== 'function') return store?.confirmDiscardDirtyChecksDraft?.(names);
  const content = checksClashLeaveContent({ activities: names, clash }, localizeOr);
  const action = await choose({
    title: localizeOr('FABRICATE.Admin.Manager.NavigationDirty.Title', 'Save unsaved changes?'),
    content: `<p>${content}</p>`,
    choices: [
      {
        action: 'save',
        label: localizeOr('FABRICATE.Admin.Manager.Checks.Clash.SaveTheRest', 'Save the rest'),
        icon: 'fas fa-save',
      },
      {
        action: 'discard',
        label: localizeOr('FABRICATE.Admin.Manager.NavigationDirty.Discard', 'Discard Changes'),
        icon: 'fas fa-trash',
      },
      {
        action: 'cancel',
        label: localizeOr('FABRICATE.Admin.Manager.NavigationDirty.Cancel', 'Keep Editing'),
        icon: 'fas fa-times',
      },
    ],
    defaultAction: 'cancel',
  });
  return action === 'save' || action === 'discard' ? action : 'cancel';
}
