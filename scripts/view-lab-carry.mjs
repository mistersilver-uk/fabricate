#!/usr/bin/env node
/**
 * The PR capture's carry (see `scripts/lib/viewLabCarryCommand.js`).
 *
 * Commands:
 *   plan  --pr N --body-file F --required IDS --selected IDS --render B --library KEYS
 *         write apps, carry, carry_head and verify to $GITHUB_OUTPUT (stdout without it)
 *   fetch --pr N --from HEAD --cases IDS --output-dir DIR --record FILE
 *         download every carried frame into DIR and its provenance into FILE
 */
import { runCarryCommand } from './lib/viewLabCarryCommand.js';
import { loadS3Config } from './ui-pr-screenshot-evidence.mjs';

try {
  await runCarryCommand(process.argv.slice(2), { s3: loadS3Config() });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
