/**
 * The key a recipe detail's `itemDetails` holds a row's details under: `result:<resultId>`,
 * `ingredient:<groupId>:<optionIndex>[:<partIndex>]` or `tool:<toolId>`, prefixed
 * `step:<stepId>:` where the recipe has several steps (`ui-crafting-app` § Item details).
 */
export function itemDetailsKey({ stepId = null, kind, id, optionIndex = null, partIndex = null }) {
  const subject =
    kind === 'ingredient'
      ? [
          kind,
          id,
          optionIndex,
          ...(partIndex === null || partIndex === undefined ? [] : [partIndex]),
        ]
      : [kind, id];
  return [...(stepId ? ['step', stepId] : []), ...subject].join(':');
}
