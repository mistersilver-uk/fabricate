/** Name-keyed reads of a multi-document create, whose reply Foundry does not promise in request order. */

/** The one document in `created` named `name`; throws when none or several carry it. */
export function pickCreatedByName(created, name) {
  const matches = created.filter((document) => document?.name === name);
  if (matches.length !== 1) {
    throw new Error(`expected one created ${name}, found ${matches.length}`);
  }
  return matches[0];
}

/**
 * Define `pickCreatedByName` as `globalThis.__fabricateSmokePickCreated` in `page`, for the next
 * `page.evaluate` body: that body is serialized, so it cannot reach this module's exports itself.
 */
export async function installCreatedPicker(page) {
  await page.evaluate(`globalThis.__fabricateSmokePickCreated = ${pickCreatedByName};`);
}
