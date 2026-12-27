// A Routed task's outcome tiers, as its listing row sends them, in the shape `OutcomeLadder`
// draws: the player's inspector and the GM's Results rail both read this one mapper, so the rail
// shows what the player sees. `localize` is injected.

/** A drop the world left nameless still has to be named, so the row names the kind. */
const NAMELESS_DROP = 'FABRICATE.Labels.UnknownComponent';
/** A Routed outcome the engine would refuse, shared by several sets or a success none lists. */
const NEEDS_SETUP = 'FABRICATE.App.Gathering.Detail.OutcomeNeedsSetup';

/** Each yield of `items`, a nameless one named by its kind. */
export function namedYields(items, localize) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    ...item,
    name: item.name || localize(NAMELESS_DROP),
  }));
}

/** `tiers` in their sent order, each with its band, a refused one saying it needs setup. */
export function routedLadderTiers(tiers, localize) {
  return (Array.isArray(tiers) ? tiers : []).map((tier) => ({
    ...tier,
    yields: namedYields(tier.yields, localize),
    ...(tier.refused && { emptyText: localize(NEEDS_SETUP) }),
  }));
}
