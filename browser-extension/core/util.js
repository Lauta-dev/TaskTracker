const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const WEEKDAYS_ES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

export function pad2(value) {
  return String(value).padStart(2, '0');
}

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

export function capitalize(text) {
  const s = String(text ?? '');
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function todayISO(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidDateString(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day > daysInMonth) return false;
  return year >= 1900 && year <= 2200;
}

export function currentMonthKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function isValidMonthKey(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function parseMonthKey(key) {
  const [year, month] = String(key).split('-').map(Number);
  return { year, month };
}

export function addMonths(monthKey, delta) {
  const { year, month } = parseMonthKey(monthKey);
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function monthName(monthKey) {
  const { month } = parseMonthKey(monthKey);
  return MONTHS_ES[month - 1] || '';
}

export function monthYearLabel(monthKey) {
  const { year } = parseMonthKey(monthKey);
  return `${capitalize(monthName(monthKey))} ${year}`;
}

export function entryDateKey(entry) {
  const dates = String(entry?.date ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (dates) return `${dates[1]}-${dates[2]}-${dates[3]}`;
  if (entry?.year && entry?.month) {
    const candidates = [
      entry.date ? new Date(entry.date) : null,
    ].filter(Boolean);
    const parsed = candidates.find((d) => !Number.isNaN(d.getTime()));
    if (parsed) {
      return `${entry.year}-${pad2(entry.month)}-${pad2(parsed.getUTCDate())}`;
    }
    return `${entry.year}-${pad2(entry.month)}-01`;
  }
  return '';
}

export function entryMonthKey(entry) {
  const year = Number(entry?.year);
  const month = Number(entry?.month);
  if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12) {
    return `${year}-${pad2(month)}`;
  }
  const key = String(entry?.date ?? '').slice(0, 7);
  return isValidMonthKey(key) ? key : '';
}

export function monthKeyFromDate(dateStr) {
  const key = String(dateStr ?? '').slice(0, 7);
  return isValidMonthKey(key) ? key : '';
}

export function shortDateLabel(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey ?? ''));
  if (!match) return String(dateKey ?? '');
  const day = Number(match[3]);
  const month = MONTHS_ES[Number(match[2]) - 1] || '';
  return `${day} ${month.slice(0, 3)}`;
}

export function longDateLabel(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey ?? ''));
  if (!match) return String(dateKey ?? '');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const weekday = WEEKDAYS_ES[new Date(year, month - 1, day).getDay()] || '';
  return `${capitalize(weekday)} ${day} de ${MONTHS_ES[month - 1]}`;
}

const MAX_FORMULA_SECONDS = 10000 * 3600;

// Evalúa una fórmula aritmética en minutos, por ejemplo "=24x5" o "=(30+15)x2".
// No usa eval: analiza la expresión con un parser descendente seguro.
// Devuelve segundos enteros o null si la fórmula no es válida o no es positiva.
export function evaluateDurationFormula(value) {
  let source = String(value ?? '').trim();
  if (source.startsWith('=')) source = source.slice(1);
  if (!source.trim()) return null;
  source = source.replace(/,/g, '.').replace(/[xX×·]/g, '*').replace(/÷/g, '/');
  if (!/^[0-9+\-*/().\s]+$/.test(source)) return null;

  let index = 0;
  const length = source.length;

  function skipSpaces() {
    while (index < length && /\s/.test(source[index])) index += 1;
  }

  function parseNumber() {
    skipSpaces();
    const match = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(source.slice(index));
    if (!match) throw new Error('number');
    index += match[0].length;
    const number = Number(match[0]);
    if (!Number.isFinite(number)) throw new Error('number');
    return number;
  }

  function parseFactor() {
    skipSpaces();
    const char = source[index];
    if (char === '+' || char === '-') {
      index += 1;
      const value = parseFactor();
      return char === '-' ? -value : value;
    }
    if (char === '(') {
      index += 1;
      const value = parseExpression();
      skipSpaces();
      if (source[index] !== ')') throw new Error('paren');
      index += 1;
      return value;
    }
    return parseNumber();
  }

  function parseTerm() {
    let value = parseFactor();
    while (true) {
      skipSpaces();
      const char = source[index];
      if (char !== '*' && char !== '/') break;
      index += 1;
      const right = parseFactor();
      if (char === '/') {
        if (right === 0) throw new Error('division');
        value /= right;
      } else {
        value *= right;
      }
      if (!Number.isFinite(value)) throw new Error('overflow');
    }
    return value;
  }

  function parseExpression() {
    let value = parseTerm();
    while (true) {
      skipSpaces();
      const char = source[index];
      if (char !== '+' && char !== '-') break;
      index += 1;
      const right = parseTerm();
      value = char === '+' ? value + right : value - right;
      if (!Number.isFinite(value)) throw new Error('overflow');
    }
    return value;
  }

  try {
    const minutes = parseExpression();
    skipSpaces();
    if (index !== length || !Number.isFinite(minutes)) return null;
    const seconds = Math.round(minutes * 60);
    if (seconds <= 0 || seconds > MAX_FORMULA_SECONDS) return null;
    return seconds;
  } catch {
    return null;
  }
}

// Acepta 45 (minutos), 45m, 1h 30m, 1:30:00, 45:00, 1,5h y fórmulas como =24x5.
// Devuelve segundos enteros o null si no se puede interpretar.
export function parseDuration(value) {
  if (value === null || value === undefined) return null;
  let s = String(value).trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('=')) return evaluateDurationFormula(s);
  s = s.replace(/,/g, '.').replace(/\s+/g, ' ');

  if (/^\d+(?:\.\d+)?$/.test(s)) {
    return Math.round(Number(s) * 60);
  }

  const unitPattern = '(?:horas?|hrs?|h|minutos?|mins?|min|m|segundos?|segs?|seg|s)';
  const compact = s.replace(/\s+/g, '');
  const fullUnit = new RegExp(`^(?:\\d+(?:\\.\\d+)?${unitPattern})+$`);
  if (fullUnit.test(compact)) {
    const tokenRe = new RegExp(`(\\d+(?:\\.\\d+)?)(horas?|hrs?|h|minutos?|mins?|min|m|segundos?|segs?|seg|s)`, 'g');
    let total = 0;
    let match;
    while ((match = tokenRe.exec(compact))) {
      const amount = Number(match[1]);
      const unit = match[2];
      if (unit.startsWith('h')) total += amount * 3600;
      else if (unit.startsWith('min') || unit === 'm') total += amount * 60;
      else total += amount;
    }
    return Math.round(total);
  }

  const parts = s.split(':').map((part) => part.trim());
  if (parts.length === 2 || parts.length === 3) {
    if (!parts.every((part) => /^\d+$/.test(part))) return null;
    const nums = parts.map(Number);
    if (parts.length === 2) {
      const [minutes, seconds] = nums;
      return minutes * 60 + seconds;
    }
    const [hours, minutes, seconds] = nums;
    return hours * 3600 + minutes * 60 + seconds;
  }

  return null;
}

export function formatHMS(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '';
  const total = Math.max(0, Math.round(Number(seconds)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${hours}:${pad2(minutes)}:${pad2(secs)}`;
}

// Formato corto para rellenar el campo: 3:33 o 1:02:03.
export function formatDurationShort(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return '';
  const total = Math.max(0, Math.round(Number(seconds)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${pad2(minutes)}:${pad2(secs)}`;
  return `${minutes}:${pad2(secs)}`;
}

// Vista previa humana de lo escrito en el campo Duración.
export function durationPreview(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return { state: 'empty', seconds: null, text: '', formula: false };
  const formula = raw.startsWith('=');
  const seconds = parseDuration(raw);
  if (seconds === null || seconds <= 0) {
    return {
      state: 'invalid',
      seconds: null,
      text: formula ? 'Fórmula no válida' : 'Duración no válida',
      formula,
    };
  }
  const human = formatDuration(seconds);
  if (formula) {
    const minutes = Number((seconds / 60).toFixed(2));
    return { state: 'valid', seconds, text: `${human} (${minutes} min)`, formula: true };
  }
  return { state: 'valid', seconds, text: human, formula: false };
}

export function durationToInputValue(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  const seconds = parseDuration(text);
  return seconds === null ? text : formatHMS(seconds);
}

export function formatDuration(seconds, { empty = 'Sin tiempo' } = {}) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) {
    return empty;
  }
  const total = Math.max(0, Math.round(Number(seconds)));
  if (total === 0) return '0 min';
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    const parts = [`${hours} h`];
    if (minutes > 0) parts.push(`${minutes} min`);
    if (secs > 0) parts.push(`${secs} s`);
    return parts.join(' ');
  }
  if (minutes > 0) return secs > 0 ? `${minutes} min ${secs} s` : `${minutes} min`;
  return `${secs} s`;
}

export function normalizeBaseUrl(input) {
  let value = String(input ?? '').trim();
  if (!value) throw new Error('Ingresa la dirección de la API.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `http://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('La dirección de la API no es válida.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('La dirección de la API debe usar http:// o https://.');
  }
  if (url.username || url.password) {
    throw new Error('No incluyas usuario ni contraseña en la dirección de la API.');
  }
  url.hash = '';
  url.search = '';
  const pathname = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${pathname}`;
}

export function normalizeUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  let candidate = raw;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    candidate = candidate.startsWith('//') ? `https:${candidate}` : `https://${candidate}`;
  }
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('El enlace no es una URL válida.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('El enlace debe empezar con http:// o https://.');
  }
  if (!url.hostname) throw new Error('El enlace no tiene un dominio válido.');
  return url.href;
}

export function safeExternalUrl(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  try {
    const href = normalizeUrl(text);
    const url = new URL(href);
    const host = url.hostname;
    if (host === 'localhost' || host.includes('.')) return href;
    return null;
  } catch {
    return null;
  }
}

export function displayUrl(href) {
  try {
    const url = new URL(href);
    const path = url.pathname === '/' ? '' : url.pathname.replace(/\/$/, '');
    return `${url.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return href;
  }
}

export function sortEntriesDesc(entries) {
  return [...entries].sort((a, b) => {
    const da = entryDateKey(a);
    const db = entryDateKey(b);
    if (da !== db) return da < db ? 1 : -1;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

export function entriesForMonth(entries, monthKey) {
  return entries.filter((entry) => entryMonthKey(entry) === monthKey);
}

export function maxConsecutiveDays(sortedDayNumbers) {
  let best = 0;
  let run = 0;
  let previous = null;
  for (const day of sortedDayNumbers) {
    if (previous !== null && day === previous + 1) run += 1;
    else run = 1;
    if (run > best) best = run;
    previous = day;
  }
  return best;
}

export function computeMonthSummary(entries, monthKey) {
  const monthEntries = entriesForMonth(entries, monthKey);
  const byDay = {};
  const byType = {};
  let totalSeconds = 0;

  for (const entry of monthEntries) {
    const seconds = parseDuration(entry.duration) ?? 0;
    totalSeconds += seconds;

    const typeKey = String(entry.type ?? '').trim() || 'Sin tipo';
    byType[typeKey] = (byType[typeKey] || 0) + 1;

    const dateKey = entryDateKey(entry);
    if (dateKey) {
      if (!byDay[dateKey]) byDay[dateKey] = { seconds: 0, sessions: 0 };
      byDay[dateKey].seconds += seconds;
      byDay[dateKey].sessions += 1;
    }
  }

  const dayNumbers = Object.keys(byDay)
    .map((key) => Number(key.slice(8, 10)))
    .filter((day) => Number.isInteger(day) && day > 0)
    .sort((a, b) => a - b);

  return {
    entries: monthEntries,
    totalSeconds,
    sessions: monthEntries.length,
    activeDays: Object.keys(byDay).length,
    bestStreak: maxConsecutiveDays(dayNumbers),
    byType,
    byDay,
  };
}

export function entrySeconds(entry) {
  return parseDuration(entry?.duration);
}

export function formatEntryDuration(entry, { empty = 'Sin tiempo' } = {}) {
  const seconds = entrySeconds(entry);
  if (seconds !== null) return formatDuration(seconds, { empty });
  const raw = String(entry?.duration ?? '').trim();
  return raw || empty;
}

export function monthComparisonText(currentSeconds, previousSeconds, previousMonthKey) {
  const previousName = monthName(previousMonthKey);
  if (currentSeconds === previousSeconds) {
    if (currentSeconds === 0) return `Sin registros en ${previousName} ni en este mes.`;
    return `Mismo tiempo registrado que en ${previousName}.`;
  }
  const diff = Math.abs(currentSeconds - previousSeconds);
  if (previousSeconds === 0) {
    return `${formatDuration(currentSeconds)} registrados; ${previousName} quedó sin registros.`;
  }
  if (currentSeconds > previousSeconds) {
    return `${formatDuration(diff)} más que en ${previousName}.`;
  }
  return `${formatDuration(diff)} menos que en ${previousName}.`;
}
