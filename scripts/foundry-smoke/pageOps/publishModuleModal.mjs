/**
 * The Publish modal as a GM drives it, and the module ZIP it hands to the download seam. The seam
 * is Foundry's `saveDataToFile`, which the walk replaces to keep the bytes: a headless browser
 * writes a real download somewhere the host cannot read back.
 */
import { closeOpenApplications } from './pageLifecycle.mjs';

const MODAL = '[data-publish-module]';
const DOWNLOAD = `${MODAL} [data-publish-download]`;
const SETTLE_TIMEOUT = 30_000;

/**
 * Keep the next download's bytes in the page. Foundry's `saveDataToFile` is frozen, so the Blob it
 * links and the click it dispatches are what the walk intercepts.
 */
async function installDownloadCollector(page) {
  await page.evaluate(() => {
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- a page handle the walk reads back and replaces on the next publish.
    globalThis.__fabricateSmokeDownloads = [];
    let blob = null;
    URL.createObjectURL = (candidate) => {
      blob = candidate;
      return 'blob:fabricate-smoke';
    };
    const dispatch = EventTarget.prototype.dispatchEvent;
    HTMLAnchorElement.prototype.dispatchEvent = function collect(event) {
      if (event?.type !== 'click' || !this.download) return dispatch.call(this, event);
      const held = blob;
      globalThis.__fabricateSmokeDownloads.push({
        type: held?.type ?? '',
        filename: this.download,
        bytes: held ? held.arrayBuffer().then((buffer) => [...new Uint8Array(buffer)]) : [],
      });
      return true;
    };
  });
}

async function collectedDownload(page) {
  const download = await page.evaluate(async () => {
    const [{ type, filename, bytes }] = globalThis.__fabricateSmokeDownloads;
    return { type, filename, bytes: await bytes };
  });
  return { bytes: Buffer.from(download.bytes), type: download.type, filename: download.filename };
}

/**
 * Open the manager and its Publish modal, waiting for the first plan to finish. Every system is
 * selected at first, so Download may be blocked by a system the walk does not publish.
 */
export async function openPublishModal(page) {
  await page.evaluate(async () => {
    (await game.fabricate.api.loadCraftingSystemManagerAppClass()).show();
  });
  await page.locator('.fabricate-manager').first().waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('[data-manager-publish-module]').first().click();
  await page.locator(MODAL).first().waitFor({ state: 'visible', timeout: 10_000 });
  await page
    .locator(`${MODAL} [data-publish-checking]`)
    .waitFor({ state: 'detached', timeout: SETTLE_TIMEOUT });
}

/** Wait until no plan is running and Download is available; a timeout names what the modal says. */
async function awaitPlanSettled(page) {
  try {
    await page
      .locator(`${MODAL} [data-publish-checking]`)
      .waitFor({ state: 'detached', timeout: SETTLE_TIMEOUT });
    await page
      .locator(`${DOWNLOAD}:not([aria-disabled="true"])`)
      .waitFor({ state: 'attached', timeout: SETTLE_TIMEOUT });
  } catch (error) {
    const said = await page
      .evaluate(
        ({ modal }) => {
          const root = document.querySelector(modal);
          const checked = [...(root?.querySelectorAll('[data-publish-select]') ?? [])]
            .filter((box) => box.checked)
            .map((box) => box.dataset.publishSelect);
          const text = (selector) => root?.querySelector(selector)?.textContent?.trim() ?? '';
          return {
            checked,
            headline: text('[data-publish-headline]'),
            blocked: text('[data-publish-blocked]'),
            findings: text('[data-publish-findings]').slice(0, 600),
            tail: (root?.textContent ?? '').replaceAll(/\s+/g, ' ').slice(-500),
          };
        },
        { modal: MODAL }
      )
      .catch(() => ({}));
    error.message += `\nPublish modal state: ${JSON.stringify(said)}`;
    throw error;
  }
}

/**
 * Wait until the modal has taken up the typed Export Versions: its checking marker is on screen,
 * so a re-plan is under way, or no plan is running, Download is available and every version input
 * holds what was typed. `awaitPlanSettled` then waits for that re-plan to finish.
 */
async function awaitReplanStarted(page, versions) {
  await page.waitForFunction(
    ({ modal, versions }) => {
      const root = document.querySelector(modal);
      if (!root) return false;
      if (root.querySelector('[data-publish-checking]')) return true;
      const download = root.querySelector('[data-publish-download]');
      if (!download || download.getAttribute('aria-disabled') === 'true') return false;
      return Object.entries(versions).every(
        ([systemId, version]) =>
          root.querySelector(`[data-publish-version="${CSS.escape(systemId)}"]`)?.value === version
      );
    },
    { modal: MODAL, versions },
    { timeout: SETTLE_TIMEOUT }
  );
}

/**
 * Publish through the modal. `fields` fills the module fields, `versions` types an Export Version
 * per system id, and `selected` (system ids) replaces the checked set when given. Answers the
 * download's bytes and filename; the modal closes itself on success.
 */
export async function publishThroughModal(page, { fields, versions = {}, selected = null }) {
  await installDownloadCollector(page);
  await openPublishModal(page);
  if (selected) {
    const rows = await page.locator(`${MODAL} [data-publish-select]`).all();
    for (const row of rows) {
      const id = await row.getAttribute('data-publish-select');
      await row.setChecked(selected.includes(id), { force: true });
    }
  }
  for (const [field, value] of Object.entries(fields)) {
    await page.locator(`${MODAL} [data-publish-field="${field}"]`).fill(value);
  }
  await page.locator(`${MODAL} [data-publish-field="id"]`).dispatchEvent('change');
  for (const [systemId, version] of Object.entries(versions)) {
    await page.locator(`${MODAL} [data-publish-version="${systemId}"]`).fill(version);
  }
  await awaitReplanStarted(page, versions);
  await awaitPlanSettled(page);
  await page.locator(DOWNLOAD).click();
  await page.waitForFunction(() => globalThis.__fabricateSmokeDownloads?.length > 0, null, {
    timeout: SETTLE_TIMEOUT,
  });
  await page.locator(MODAL).waitFor({ state: 'detached', timeout: SETTLE_TIMEOUT });
  const download = await collectedDownload(page);
  await closeOpenApplications(page);
  return download;
}
