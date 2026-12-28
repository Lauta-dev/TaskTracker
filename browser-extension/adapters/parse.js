import { durationPreview } from '@ext/core/util.js';

// Contrato {secs, error} de src/parse.js para DurationField, con parser puro
// (sin eval / new Function, exigido por la CSP de MV3).
export function parseDuration(value) {
  const preview = durationPreview(value);
  if (preview.state !== 'valid') return { secs: 0, error: preview.text };
  return { secs: preview.seconds, error: null };
}
