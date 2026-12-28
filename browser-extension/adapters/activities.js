import { DEFAULT_SOURCES, SKILL_TYPES } from '@ext/core/constants.js';

let dynamicSources = [];

export function setDynamicSources(values = []) {
  const unique = [...new Set(
    values.map((v) => String(v ?? '').trim()).filter(Boolean),
  )];
  dynamicSources = unique.filter((v) => !DEFAULT_SOURCES.includes(v));
}

// listOptions(area, kind) tal como lo usa EnglishForm:
// 'hab' → habilidades (Tipo), 'rec' → fuentes (Fuente + detectadas).
export function listOptions(_area, kind) {
  if (kind === 'hab') return [...SKILL_TYPES];
  return [...DEFAULT_SOURCES, ...dynamicSources];
}
