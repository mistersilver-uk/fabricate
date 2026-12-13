/** Name-keyed reads of a multi-document create, whose reply Foundry does not promise in request order. */

/** Stable identity of the refusal, so a caller or a test tells it from another without prose. */
export const CREATED_BY_NAME_CODES = Object.freeze({
  CREATED_NOT_ONE: 'CREATED_NOT_ONE',
});

/** The one document in `created` named `name`; throws when none or several carry it. */
export function pickCreatedByName(created, name) {
  const matches = created.filter((document) => document?.name === name);
  if (matches.length !== 1) {
    // The function is serialized into the page, so the code is a literal rather than a reference.
    throw Object.assign(new Error(`expected one created ${name}, found ${matches.length}`), {
      code: 'CREATED_NOT_ONE',
    });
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
