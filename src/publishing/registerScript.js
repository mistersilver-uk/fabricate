/** The generated module's `scripts/register.js`, which registers the publication with Fabricate. */

/** The path of the Publication Manifest inside the module folder, as `register.js` names it. */
export const PUBLICATION_MANIFEST_PATH = 'publication.json';

/** The path of the registration script inside the module folder, as `module.json` lists it. */
export const REGISTER_SCRIPT_PATH = 'scripts/register.js';

/**
 * The one-statement registration script, with the module id JSON-encoded, followed by a newline.
 *
 * @param {string} moduleId
 * @returns {string}
 */
export function buildRegisterScript(moduleId) {
  const request = `{ moduleId: ${JSON.stringify(moduleId)}, publication: '${PUBLICATION_MANIFEST_PATH}' }`;
  return `Hooks.once('fabricate.registerPublications', (api) => api.publications.register(${request}));\n`;
}
