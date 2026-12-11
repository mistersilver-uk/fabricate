/**
 * The destination roster a copy-mode import matches source references against. An
 * absent store answers empty, so everything mints, which is correct for an unmigrated world.
 */
export function buildWorldEntityIndex(fabricate) {
  return {
    components: fabricate?.getComponentScopeStore?.()?.listEntities?.() ?? [],
    essences: fabricate?.getEssenceScopeStore?.()?.listEntities?.() ?? [],
    tools: fabricate?.getToolScopeStore?.()?.listEntities?.() ?? [],
  };
}
