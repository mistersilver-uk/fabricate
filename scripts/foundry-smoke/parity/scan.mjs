/**
 * Fails when any file under the capture directory holds a Foundry secret's value, so the
 * workflow never uploads one. Usage: `node scan.mjs <dir>`, with the secrets in the environment.
 */

import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

import { MINIMUM_SECRET_LENGTH, leakedSecrets } from './manifest.mjs';

const SECRET_NAMES = ['FOUNDRY_USERNAME', 'FOUNDRY_PASSWORD', 'FOUNDRY_LICENSE_KEY'];

// The capture directory, confined to the working tree so an argument cannot point the scan elsewhere.
const root = process.cwd();
const dir = resolve(root, process.argv[2] ?? '');
const inside = relative(root, dir);
if (
  inside === '' ||
  inside === '..' ||
  inside.startsWith(`..${sep}`) ||
  resolve(root, inside) !== dir
) {
  process.stdout.write(
    `refusing to scan ${process.argv[2] ?? '(none)'}: not a directory inside ${root}\n`
  );
  process.exit(1);
}
// The repository's own public addresses, which the product's docs links print.
const owner = process.env.GITHUB_REPOSITORY_OWNER ?? '';
const PUBLIC_PHRASES = owner ? [`${owner}.github.io`, `github.com/${owner}`] : [];
const secrets = Object.fromEntries(SECRET_NAMES.map((name) => [name, process.env[name] ?? '']));
const hits = [];
let files = [];
try {
  files = await readdir(dir, { recursive: true });
} catch {
  process.stdout.write(`nothing to scan at ${dir}\n`);
}
for (const file of files) {
  if (!(await stat(join(dir, file))).isFile()) continue;
  // Read as UTF-8, so a non-ASCII value is compared as the page wrote it.
  const text = await readFile(join(dir, file), 'utf8');
  const cleaned = PUBLIC_PHRASES.reduce((rest, phrase) => rest.split(phrase).join(' '), text);
  for (const name of leakedSecrets(text, secrets, PUBLIC_PHRASES)) {
    // Where it sits, with the value itself masked, so a false match can be told from a leak.
    const at = cleaned.indexOf(secrets[name]);
    const around = cleaned
      .slice(Math.max(0, at - 80), at + secrets[name].length + 80)
      .replaceAll(secrets[name], '<masked>')
      .replaceAll(/[^ -~]+/g, ' ');
    hits.push(`${file} holds ${name}: …${around}…`);
  }
}
if (hits.length > 0) {
  process.stdout.write(`SECRET FOUND\n  ${hits.join('\n  ')}\n`);
  process.exit(1);
}
const skipped = Object.entries(secrets)
  .filter(([, value]) => value.length > 0 && value.length < MINIMUM_SECRET_LENGTH)
  .map(([name]) => name);
if (skipped.length > 0) {
  process.stdout.write(`secret scan: ${skipped.join(', ')} too short to seek, not sought\n`);
}
process.stdout.write(`secret scan: ${files.length} files clean\n`);
