/** The name a published module's ZIP downloads under: `{id}-{version}.zip`. */
export function moduleZipFilename({ id, version }) {
  return `${id}-${version}.zip`;
}
