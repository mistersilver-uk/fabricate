/**
 * The key a recipe detail's `itemDetails` holds a row's details under: `result:<resultId>`,
 * `ingredient:<setId>:<groupId>:<optionIndex>[:<partIndex>]` or `tool:<toolId>`, prefixed
 * `step:<stepId>:` where the recipe has several steps (`ui-crafting-app` § Item details).
 */
export function itemDetailsKey({
  stepId = null,
  kind,
  setId = '',
  id,
  optionIndex = null,
  partIndex = null,
}) {
  const subject =
    kind === 'ingredient'
      ? [
          kind,
          setId ?? '',
          id,
          optionIndex,
          ...(partIndex === null || partIndex === undefined ? [] : [partIndex]),
        ]
      : [kind, id];
  return [...(stepId ? ['step', stepId] : []), ...subject].join(':');
}

/**
 * The key of `itemDetails`' result entry for `resultId`, or `''`. Steps may share a result id: then
 * the entry whose component is `componentId` wins, else the last step's, the one the outputs draw.
 */
export function resultDetailsKey(itemDetails, resultId, componentId = null) {
  if (!resultId) return '';
  const keys = Object.entries(itemDetails ?? {})
    .filter(([, entry]) => entry?.kind === 'result' && entry.resultId === resultId)
    .map(([key]) => key);
  const named = componentId
    ? keys.findLast((key) => itemDetails[key].componentId === componentId)
    : undefined;
  return named ?? keys.at(-1) ?? '';
}
