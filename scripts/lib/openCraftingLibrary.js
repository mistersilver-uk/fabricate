/**
 * The one step that opens the Crafting tab's recipe library. The tab opens on the workshop, so a
 * harness that reads the library's rows or its search takes this step first; below a content width
 * of 960px the column that holds the link is a drawer, so the step opens that first.
 */

export const CRAFTING_LIBRARY_LINK = '[data-crafting-page-link="library"]';
const BROWSE = '[data-crafting-browse]';
const LIBRARY = '[data-crafting-browser]';

/**
 * @param {{ locator: (selector: string) => any }} scope A Playwright page or locator holding the
 *   Crafting tab.
 * @param {{ timeout?: number }} [options]
 */
export async function openCraftingLibrary(scope, { timeout = 15_000 } = {}) {
  const link = scope.locator(CRAFTING_LIBRARY_LINK).first();
  await scope
    .locator(`${CRAFTING_LIBRARY_LINK}, ${BROWSE}, ${LIBRARY}`)
    .first()
    .waitFor({ timeout });
  // Already on the library: its column holds only filters, so there is no link to press.
  if (await scope.locator(LIBRARY).first().isVisible()) return;
  if (!(await link.isVisible())) await scope.locator(BROWSE).first().click({ timeout });
  await link.click({ timeout });
  await scope.locator(LIBRARY).first().waitFor({ state: 'visible', timeout });
}
