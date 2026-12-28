import { formatDuration } from '@ext/core/util.js';

// Vista previa humana de duración para DurationField ("2 h", "45 min", …).
export function fmtTotal(secs) {
  return formatDuration(secs);
}
