/**
 * A crafting run's stage order on the wire. The acting client sends its stored order with a start,
 * a manual execute and a stage begin; the GM's side checks it and the run holds it (`runTerms.js`).
 * An omitted `resultOrder` keeps the held order; a list replaces it, `[]` (the GM's order) too.
 * A world-time execute carries none, and a GM's continue of another user's run never replaces it.
 */

const ORDERED_ACTIONS = new Set(['start', 'execute', 'beginStep']);

const gmOnAnothersRun = (user, run) => user?.isGM === true && user.id !== run?.userId;

/** GM side: the order a command brings, or `undefined` to keep the run's. `run` is null on a start. */
export function sentRunOrder({ run = null, sender = null, payload = null } = {}) {
  const taken = Array.isArray(payload?.resultOrder) && payload.trigger !== 'worldTime';
  return taken && !(run && gmOnAnothersRun(sender, run)) ? payload.resultOrder : undefined;
}

/**
 * Client side: `command` with this client's stored order for its recipe (`readOrder` answers
 * `null` for none). A continue's recipe is the raw run record's (`readRun`), never the Journal
 * model's, which a veil can hide. An alchemy brew names no recipe, so it sends none.
 */
export function withSentCraftingOrder(command, { readOrder, readRun, currentUser }) {
  const payload = command?.payload ?? {};
  if (command?.runType !== 'crafting' || !ORDERED_ACTIONS.has(command.action)) return command;
  if (Object.hasOwn(payload, 'resultOrder') || payload.trigger === 'worldTime') return command;
  let recipeId = payload.recipeId;
  if (command.action !== 'start') {
    const run = readRun(command);
    if (!run || gmOnAnothersRun(currentUser(), run)) return command;
    recipeId = run.recipeId;
  }
  if (typeof recipeId !== 'string' || recipeId === '') return command;
  const order = readOrder({ scope: 'recipe', id: recipeId });
  if (!Array.isArray(order)) return command;
  return { ...command, payload: { ...payload, resultOrder: [...order] } };
}

/** `command` with this client's order, or as it came when the order cannot be read, so the service
 *  still answers a bad actor or run with its own refusal. */
function withReadableOrder(command, seams) {
  try {
    return withSentCraftingOrder(command, seams);
  } catch (error) {
    console.warn('Fabricate | The stage order could not be read, so none is sent', error);
    return command;
  }
}

/** `service` sending this client's order, unless a call passes `{ sendOrder: false }`. */
export function withCraftingOrderSeam(service, seams) {
  return {
    ...service,
    executeJournalRunCommand: (command, options = {}) => {
      const { sendOrder = true, ...forwarded } = options ?? {};
      const sent = sendOrder ? withReadableOrder(command, seams) : command;
      return service.executeJournalRunCommand(sent, forwarded);
    },
  };
}
