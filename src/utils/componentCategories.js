/**
 * Component category vocabulary, re-exported from the shared implementation.
 */
export {
  GENERAL_CATEGORY_NAME as GENERAL_COMPONENT_CATEGORY,
  getCategoryLabel as getComponentCategoryLabel,
  getEffectiveCategoryNames as getEffectiveComponentCategories,
  isGeneralCategoryName as isGeneralComponentCategory,
  normalizeCategoryName as normalizeComponentCategory,
  normalizeCustomCategoryNames as normalizeCustomComponentCategories,
} from './categoryNormalization.js';
