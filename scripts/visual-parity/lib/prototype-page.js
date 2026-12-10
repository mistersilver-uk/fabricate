/** Opening a prototype, from a file or as a served Design Canvas bundle. */
import { realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The origin a served bundle is answered on; nothing is listening there, routing answers it. */
export const PROTOTYPE_ORIGIN = 'https://prototype.parity';

/**
 * The file a request path names inside `dir`, or `null` when it would leave `dir` — by `..`, by a
 * sibling directory sharing `dir`'s prefix, or through a symbolic link that points outside it.
 * A `decoded` path is taken as it is, so a literal `%` in a file name is not decoded twice.
 */
export function servedFile(dir, requestPath, { decoded = false } = {}) {
  let root;
  let file;
  try {
    root = realpathSync(dir);
    file = realpathSync(
      resolve(root, `.${decoded ? requestPath : decodeURIComponent(requestPath)}`)
    );
  } catch {
    return null;
  }
  return file === root || !file.startsWith(root + sep) ? null : file;
}

/**
 * Open the spec's prototype in a new page. `prototype.path` loads a file; `prototype.serveDir` with
 * `prototype.entry` serves that directory through request routing, which a `.dc.html` bundle needs
 * because it fetches its own document and cannot load from `file://`.
 */
export async function openPrototypePage(browser, prototype, viewport = prototype.viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  let url;
  if (prototype.serveDir) {
    const dir = resolve(process.cwd(), prototype.serveDir);
    await page.route(`${PROTOTYPE_ORIGIN}/**`, (route) => {
      const file = servedFile(dir, new URL(route.request().url()).pathname);
      return file ? route.fulfill({ path: file }) : route.abort();
    });
    url = `${PROTOTYPE_ORIGIN}/${encodeURIComponent(prototype.entry)}`;
  } else {
    url = pathToFileURL(resolve(process.cwd(), prototype.path)).href;
  }
  await page.goto(url, { waitUntil: 'load' });
  if (prototype.readySelector) {
    await page.waitForSelector(prototype.readySelector, {
      state: prototype.readyState ?? 'visible',
      timeout: 60_000,
    });
  }
  await page.waitForTimeout(prototype.settleMs ?? 1500);
  return page;
}
