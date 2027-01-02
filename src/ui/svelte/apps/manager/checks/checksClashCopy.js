/**
 * The words of the Checks Studio's "Changed elsewhere" Notice and leave prompt (#3847), built from
 * the route model's `checksClash`: which setting was changed elsewhere, on which check and section,
 * what is saved now and what the GM has, and what each choice does. `say(key, fallback, data)`
 * localizes, so this module stays pure.
 */
import { CHECK_SETTING_TABS, checkSettingField, settingCount } from './checkSettingFields.js';

const CHECK_NAMES = Object.freeze({
  crafting: ['FABRICATE.Admin.Manager.Checks.Crafting.PageTitle', 'Crafting check'],
  salvage: ['FABRICATE.Admin.Manager.Checks.Salvage.PageTitle', 'Salvage check'],
  gathering: ['FABRICATE.Admin.Manager.Checks.Gathering.PageTitle', 'Gathering check'],
});

/** One value as the GM reads it, by its setting's format, or null when it is not shown. */
function shownValue(named, value, say) {
  switch (named.format) {
    case 'formula': {
      return typeof value === 'string' && value.trim() !== ''
        ? value
        : say('FABRICATE.Admin.Manager.Checks.Clash.NoFormula', 'no formula');
    }
    case 'dc': {
      return say('FABRICATE.Admin.Manager.Checks.Clash.DcValue', 'DC {value}', { value });
    }
    case 'number': {
      return String(value);
    }
    case 'text': {
      return typeof value === 'string' && value !== ''
        ? value
        : say('FABRICATE.Admin.Manager.Checks.Clash.Blank', 'blank');
    }
    case 'toggle': {
      return value === true
        ? say('FABRICATE.Admin.Manager.Checks.Clash.On', 'on')
        : say('FABRICATE.Admin.Manager.Checks.Clash.Off', 'off');
    }
    case 'count': {
      const count = settingCount(value);
      const [oneKey, one, manyKey, many] = named.noun;
      return count === 1 ? say(oneKey, one) : say(manyKey, many, { count });
    }
    default: {
      return null;
    }
  }
}

/** One held setting in the GM's words: its check, name, section and both values. */
export function clashEntryWords(entry, say) {
  const named = checkSettingField(entry.slot, entry.key) ?? {
    labelKey: 'FABRICATE.Admin.Manager.Checks.Clash.Fields.Unknown',
    fallback: 'A setting',
    tab: 'roll',
    format: null,
  };
  const [tabKey, tabFallback] = CHECK_SETTING_TABS[named.tab];
  const [checkKey, checkFallback] = CHECK_NAMES[entry.activity];
  const stored = shownValue(named, entry.stored, say);
  const draft = shownValue(named, entry.draft, say);
  return {
    check: say(checkKey, checkFallback),
    field: say(named.labelKey, named.fallback),
    tab: say(tabKey, tabFallback),
    list: named.format === 'count',
    values: stored !== null && draft !== null ? { stored, draft } : null,
  };
}

/** The detail under one held setting's title: where it is, both values and what Save does. */
function oneDetail(words, say) {
  const { tab, values, list } = words;
  if (values && list) {
    return say(
      'FABRICATE.Admin.Manager.Checks.Clash.DetailList',
      '{tab} section. Saved now: {stored}. Yours: {draft}. Keep mine replaces the saved list with yours.',
      { tab, ...values }
    );
  }
  if (values) {
    return say(
      'FABRICATE.Admin.Manager.Checks.Clash.DetailValues',
      '{tab} section. Saved now: {stored}. Yours: {draft}. Saving keeps {stored} until you choose.',
      { tab, ...values }
    );
  }
  return say(
    'FABRICATE.Admin.Manager.Checks.Clash.Detail',
    '{tab} section. Saving keeps the saved setting until you choose.',
    { tab }
  );
}

/** One evidence row of several held settings. */
function rowText(words, say) {
  const data = { check: words.check, field: words.field, tab: words.tab };
  if (!words.values) {
    return say(
      'FABRICATE.Admin.Manager.Checks.Clash.Row',
      '{check} · {field} · {tab} section',
      data
    );
  }
  return say(
    'FABRICATE.Admin.Manager.Checks.Clash.RowValues',
    '{check} · {field} · {tab} section: saved {stored}, yours {draft}',
    { ...data, ...words.values }
  );
}

/**
 * The Notice for `clash`: `{ title, detail, rows, useTheirs, keepMine }`, each action
 * `{ label, ariaLabel, description }`; `rows` lists each setting when more than one is held.
 */
export function checksClashNotice(clash, say) {
  const words = clash.entries.map((entry) => clashEntryWords(entry, say));
  const saved = clash.partial
    ? say('FABRICATE.Admin.Manager.Checks.Clash.OthersSaved', 'Your other changes were saved.')
    : '';
  const one = words.length === 1 ? words[0] : null;
  const title = one
    ? say('FABRICATE.Admin.Manager.Checks.Clash.Title', '{check}: {field} was changed elsewhere', {
        check: one.check,
        field: one.field,
      })
    : say(
        'FABRICATE.Admin.Manager.Checks.Clash.TitleMany',
        '{count} settings were changed elsewhere',
        {
          count: words.length,
        }
      );
  const rest = one
    ? oneDetail(one, say)
    : say(
        'FABRICATE.Admin.Manager.Checks.Clash.DetailMany',
        'Saving keeps the saved settings until you choose. Keep mine replaces a saved list with yours.'
      );
  const target = one
    ? one.field
    : say('FABRICATE.Admin.Manager.Checks.Clash.TheseSettings', '{count} settings', {
        count: words.length,
      });
  return {
    title,
    detail: saved ? `${saved} ${rest}` : rest,
    rows: one ? [] : words.map((entry) => rowText(entry, say)),
    useTheirs: {
      label: say('FABRICATE.Admin.Manager.Checks.Clash.UseTheirs', 'Use theirs'),
      ariaLabel: say(
        'FABRICATE.Admin.Manager.Checks.Clash.UseTheirsFor',
        'Use theirs for {field}',
        {
          field: target,
        }
      ),
      description: say(
        'FABRICATE.Admin.Manager.Checks.Clash.UseTheirsHelp',
        'Replaces your edit with the saved value.'
      ),
    },
    keepMine: {
      label: say('FABRICATE.Admin.Manager.Checks.Clash.KeepMine', 'Keep mine'),
      ariaLabel: say('FABRICATE.Admin.Manager.Checks.Clash.KeepMineFor', 'Keep mine for {field}', {
        field: target,
      }),
      description: say(
        'FABRICATE.Admin.Manager.Checks.Clash.KeepMineHelp',
        'Yours is saved the next time you save.'
      ),
    },
  };
}

/** The leave prompt's sentence while settings are held: the activities and what Save keeps. */
export function checksClashLeaveContent({ activities, clash }, say) {
  const words = clash.entries.map((entry) => clashEntryWords(entry, say));
  const listed = activities.join(', ');
  if (words.length === 1) {
    return say(
      'FABRICATE.Admin.Manager.Checks.Clash.LeaveContent',
      'These checks have unsaved changes: {activities}. {field} was also changed elsewhere, and saving now keeps that change instead of yours. Save the rest and continue, or discard them?',
      { activities: listed, field: words[0].field }
    );
  }
  return say(
    'FABRICATE.Admin.Manager.Checks.Clash.LeaveContentMany',
    'These checks have unsaved changes: {activities}. {count} settings were also changed elsewhere, and saving now keeps those changes instead of yours. Save the rest and continue, or discard them?',
    { activities: listed, count: words.length }
  );
}
