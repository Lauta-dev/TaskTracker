// Fuente única de entradas para el formulario, el pie y el calendario (Graph).
let entries = [];
let loadError = '';
let generation = 0;
const listeners = new Set();

export function getCachedEntries() {
  return entries;
}

export function getLoadError() {
  return loadError;
}

export function getGeneration() {
  return generation;
}

export function setEntries(next, { error = '' } = {}) {
  entries = Array.isArray(next) ? next : [];
  loadError = error;
  generation += 1;
  for (const fn of listeners) fn();
  try {
    window.dispatchEvent(new Event('tt:rows'));
  } catch {
    // Sin window (tests), el hub sigue funcionando.
  }
}

export function subscribeEntries(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
