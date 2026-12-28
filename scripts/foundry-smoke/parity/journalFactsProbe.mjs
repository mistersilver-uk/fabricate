/**
 * The Journal's facts of one finished gathering run, as the Journal's own projection gives them to
 * the viewer whose page runs it: what the run spent and used up, its tools and events, its cause,
 * its Progressive steps and its Routed target and margin, whether Fabricate closed it, and how
 * many entries name it. Rows GA65, GA96, GA101, GA106 and GA116 read it after their attempt.
 */

/** In-page, self-contained: the projected facts of `runId` on `actorId`'s Journal, as plain data. */
export async function journalFactsOf({ actorId, runId }) {
  const listing = await game.fabricate.listJournalForActor({ rememberedActorId: actorId });
  const named = (listing?.history ?? []).filter((run) => run?.id === runId);
  const entry = named[0] ?? null;
  const facts = entry?.gatheringFacts ?? null;
  const has = (value, key) => Boolean(value) && Object.hasOwn(value, key);
  return {
    found: Boolean(entry),
    runType: entry?.runType ?? null,
    status: entry?.status ?? null,
    entries: named.length,
    cleared: entry?.cleared === true,
    facts: facts && {
      stamina: facts.spent?.stamina ?? null,
      node: facts.spent?.node ?? null,
      usedUp: (facts.usedUp ?? []).length,
      tools: (facts.tools ?? []).map((tool) => tool?.broken === true),
      events: (facts.events ?? []).map((event) => event?.name ?? null),
      forcedMarks: (facts.events ?? []).some(
        (event) => has(event, 'forced') || has(event, 'forcedBy')
      ),
      cause: facts.cause?.code ?? null,
      causeKeys: Object.keys(facts.cause ?? {}),
      voidedBy: facts.voidedBy ?? null,
      steps: (facts.steps ?? []).map((step) => step?.state ?? null),
      stepIds: (facts.steps ?? []).map((step) => step?.id ?? null),
      target: facts.check?.target ?? null,
      margin: facts.check?.evidence?.margin ?? null,
    },
  };
}

/** Whether a cause carries nothing beyond its code but a d100 face, an outcome or event names:
 * never a trigger's id, label or forced mark. */
export function causeNamesNoTrigger(facts) {
  return (facts?.causeKeys ?? []).every((key) =>
    ['code', 'face', 'below', 'outcome', 'events'].includes(key)
  );
}
