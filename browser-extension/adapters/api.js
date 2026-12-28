// Adaptador del contrato de src/api.js de TaskTracker a la capa de extensión.
// Permite que Graph.jsx y useRows.js lean las mismas entradas que el popup,
// sin tocar los archivos del proyecto base ni usar cookies / PWA.
import { createApi } from '@ext/core/api.js';
import { getSettings } from '@ext/core/store.js';
import { entryDateKey, monthYearLabel, parseDuration } from '@ext/core/util.js';
import { getCachedEntries, getLoadError, getGeneration } from '../entries-hub.js';

export const AREAS = Object.freeze([]); // Extensión exclusiva de inglés: sin filtros de área.
export const AREA_LABEL = Object.freeze({});
export const USE_MOCK = false;
export const COLS = Object.freeze({ fecha: 1, habilidad: 2, recurso: 3, contenido: 4, hora: 5, nota: 6, area: 7 });

export function lastMonth() {
  return '';
}

export function saveLastMonth() {}

export function pendingCount() {
  return 0;
}

export function parseSheetDuration(value) {
  return parseDuration(value) ?? 0;
}

function normalizeRow(entry) {
  const key = entryDateKey(entry);
  if (!key) return null;
  return {
    key,
    area: 'ingles',
    secs: parseDuration(entry.duration) ?? 0,
    habilidad: String(entry.type || '').trim() || '—',
    recurso: String(entry.source || '').trim() || '—',
    titulo: String(entry.content || '').trim() || 'Sin título',
    url: String(entry.url || '').trim(),
    notas: String(entry.note || '').trim(),
    row: entry.id ?? null,
  };
}

export async function getRows(month = null) {
  const error = getLoadError();
  if (error) return { rows: [], live: false, error };
  const rows = getCachedEntries()
    .map(normalizeRow)
    .filter((r) => r && (!month || r.key.startsWith(month)));
  return { rows, live: true, error: '' };
}

export async function getMonthlyTotals() {
  const totals = new Map();
  for (const entry of getCachedEntries()) {
    const month = String(entryDateKey(entry)).slice(0, 7);
    if (!month) continue;
    totals.set(month, (totals.get(month) || 0) + (parseDuration(entry.duration) ?? 0));
  }
  return [...totals.keys()].sort().map((month) => ({
    month,
    label: monthYearLabel(month),
    total: totals.get(month),
  }));
}

export async function deleteRowApi(id) {
  const client = createApi(await getSettings());
  return client.deleteEntry(id);
}

export { getGeneration };
