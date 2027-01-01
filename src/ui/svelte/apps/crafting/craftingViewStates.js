// The branches the crafting view can reach before it is populated, in priority order, handed to the
// shared composition as data. The hook name and each value are the ones the smoke locators and the
// mounted suites already read, so neither is derived from `kind`.
export function buildViewStates({ isLoading, isError, isNoActor, isEmpty }, localize) {
  return [
    {
      when: isLoading,
      kind: 'loading',
      hook: 'data-crafting-state',
      value: 'loading',
      icon: 'fas fa-spinner fa-spin',
      message: localize('FABRICATE.App.Crafting.Loading'),
    },
    {
      when: isError,
      kind: 'error',
      hook: 'data-crafting-state',
      value: 'error',
      icon: 'fas fa-triangle-exclamation',
      message: localize('FABRICATE.App.Crafting.Error'),
    },
    {
      when: isNoActor,
      kind: 'empty',
      hook: 'data-crafting-state',
      value: 'no-actor',
      icon: 'fas fa-user-slash',
      message: localize('FABRICATE.App.Crafting.NoActor'),
    },
    {
      when: isEmpty,
      kind: 'empty',
      hook: 'data-crafting-state',
      value: 'empty',
      icon: 'fas fa-hammer',
      message: localize('FABRICATE.App.Crafting.Empty'),
    },
  ];
}

// Shopping-list entries enriched with display name and art from the listing. A queued recipe the
// listing no longer holds (deleted, or hidden from this player) is `missing`, and never shows its id.
export function enrichShoppingEntries(entries, summaries, localize) {
  return (entries ?? []).map((entry) => {
    const recipe = summaries.find((item) => item?.id === entry.recipeId) ?? null;
    return {
      recipeId: entry.recipeId,
      quantity: entry.quantity,
      name: recipe?.name ?? localize('FABRICATE.App.Crafting.Shopping.RecipeMissing'),
      img: recipe?.img ?? null,
      status: recipe?.browseStatus ?? '',
      requirementGap: recipe?.requirementGap ?? null,
      redacted: recipe?.redaction?.redacted === true,
      missing: recipe === null,
    };
  });
}
