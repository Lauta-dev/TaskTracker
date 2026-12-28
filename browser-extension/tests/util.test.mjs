import test from 'node:test';
import assert from 'node:assert/strict';

import {
  addMonths,
  computeMonthSummary,
  displayUrl,
  durationPreview,
  durationToInputValue,
  entryDateKey,
  entryMonthKey,
  entrySeconds,
  evaluateDurationFormula,
  formatDuration,
  formatDurationShort,
  formatEntryDuration,
  formatHMS,
  isValidDateString,
  maxConsecutiveDays,
  monthComparisonText,
  monthKeyFromDate,
  monthYearLabel,
  normalizeBaseUrl,
  normalizeUrl,
  parseDuration,
  safeExternalUrl,
  shortDateLabel,
  sortEntriesDesc,
  todayISO,
} from '../core/util.js';

test('todayISO usa la fecha local', () => {
  assert.equal(todayISO(new Date(2026, 11, 25, 23, 30)), '2026-12-25');
  assert.equal(todayISO(new Date(2026, 0, 2, 0, 5)), '2026-01-02');
});

test('fechas válidas y month keys', () => {
  assert.equal(isValidDateString('2026-10-02'), true);
  assert.equal(isValidDateString('2026-02-29'), false);
  assert.equal(isValidDateString('2024-02-29'), true);
  assert.equal(isValidDateString('2026-13-01'), false);
  assert.equal(isValidDateString('02-10-2026'), false);
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-03', -3), '2025-12');
  assert.equal(monthKeyFromDate('2026-10-02'), '2026-10');
  assert.equal(monthYearLabel('2026-10'), 'Octubre 2026');
});

test('entryDateKey y entryMonthKey toleran fechas ISO completas', () => {
  const entry = { date: '2026-09-15T03:00:00.000Z', year: 2026, month: 9 };
  assert.equal(entryDateKey(entry), '2026-09-15');
  assert.equal(entryMonthKey(entry), '2026-09');
  assert.equal(entryDateKey({ date: '2026-10-02', year: 2026, month: 10 }), '2026-10-02');
  assert.equal(entryMonthKey({ date: 'rara', year: 2026, month: 10 }), '2026-10');
  assert.equal(shortDateLabel('2026-10-02'), '2 oct');
});

test('parseDuration entiende formatos habituales', () => {
  assert.equal(parseDuration('0:23:00'), 23 * 60);
  assert.equal(parseDuration('1:05:30'), 3600 + 330);
  assert.equal(parseDuration('45'), 45 * 60);
  assert.equal(parseDuration('45m'), 45 * 60);
  assert.equal(parseDuration('1h 30m'), 90 * 60);
  assert.equal(parseDuration('1h30m'), 90 * 60);
  assert.equal(parseDuration('1,5h'), 90 * 60);
  assert.equal(parseDuration('30 min'), 30 * 60);
  assert.equal(parseDuration('45:00'), 45 * 60);
  assert.equal(parseDuration('1:30'), 90);
  assert.equal(parseDuration('0:99:00'), 99 * 60);
  assert.equal(parseDuration(''), null);
  assert.equal(parseDuration('   '), null);
  assert.equal(parseDuration('abc'), null);
  assert.equal(parseDuration('-1'), null);
  assert.equal(parseDuration('1:2:3:4'), null);
  assert.equal(parseDuration(null), null);
});

test('fórmulas de duración en minutos', () => {
  assert.equal(evaluateDurationFormula('=24x5'), 120 * 60);
  assert.equal(evaluateDurationFormula('=24*5'), 120 * 60);
  assert.equal(evaluateDurationFormula('= 30 + 15'), 45 * 60);
  assert.equal(evaluateDurationFormula('=(30+15) x 2'), 90 * 60);
  assert.equal(evaluateDurationFormula('=1.5h'), null);
  assert.equal(evaluateDurationFormula('=90 / 2'), 45 * 60);
  assert.equal(evaluateDurationFormula('=24,5x2'), 49 * 60);
  assert.equal(evaluateDurationFormula('=2×(10+5)'), 30 * 60);
  assert.equal(evaluateDurationFormula('=10-20'), null);
  assert.equal(evaluateDurationFormula('=0x5'), null);
  assert.equal(evaluateDurationFormula('=10/0'), null);
  assert.equal(evaluateDurationFormula('=alert(1)'), null);
  assert.equal(evaluateDurationFormula('='), null);
  assert.equal(evaluateDurationFormula('=999999x999999'), null);
  assert.equal(parseDuration('=24x5'), 120 * 60);
  assert.equal(parseDuration('=25'), 25 * 60);
  assert.equal(parseDuration('=abc'), null);
  assert.equal(parseDuration('=10+'), null);
});

test('vista previa de duración', () => {
  assert.deepEqual(durationPreview(''), { state: 'empty', seconds: null, text: '', formula: false });
  assert.deepEqual(durationPreview('=24x5'), {
    state: 'valid',
    seconds: 7200,
    text: '2 h (120 min)',
    formula: true,
  });
  assert.equal(durationPreview('=(30+15)x2').text, '1 h 30 min (90 min)');
  assert.deepEqual(durationPreview('1h 30m'), {
    state: 'valid',
    seconds: 5400,
    text: '1 h 30 min',
    formula: false,
  });
  assert.equal(durationPreview('1:30').text, '1 min 30 s');
  assert.equal(durationPreview('=10-20').state, 'invalid');
  assert.equal(durationPreview('=10-20').text, 'Fórmula no válida');
  assert.equal(durationPreview('abc').state, 'invalid');
  assert.equal(durationPreview('abc').text, 'Duración no válida');
  assert.equal(durationPreview('0').state, 'invalid');
});

test('formatHMS y formatDuration', () => {
  assert.equal(formatHMS(23 * 60), '0:23:00');
  assert.equal(formatHMS(3600 + 5 * 60 + 7), '1:05:07');
  assert.equal(formatHMS(0), '0:00:00');
  assert.equal(formatHMS(null), '');
  assert.equal(formatDurationShort(213), '3:33');
  assert.equal(formatDurationShort(3723), '1:02:03');
  assert.equal(formatDurationShort(0), '0:00');
  assert.equal(formatDurationShort(null), '');
  assert.equal(durationToInputValue('45m'), '0:45:00');
  assert.equal(durationToInputValue(''), '');
  assert.equal(durationToInputValue('raro'), 'raro');
  assert.equal(formatDuration(0), '0 min');
  assert.equal(formatDuration(45), '45 s');
  assert.equal(formatDuration(23 * 60), '23 min');
  assert.equal(formatDuration(23 * 60 + 20), '23 min 20 s');
  assert.equal(formatDuration(90 * 60), '1 h 30 min');
  assert.equal(formatDuration(3600), '1 h');
  assert.equal(formatDuration(3600 + 20), '1 h 20 s');
  assert.equal(formatDuration(3600 + 23 * 60 + 20), '1 h 23 min 20 s');
  assert.equal(formatDuration(null), 'Sin tiempo');
});

test('normalizeBaseUrl y normalizeUrl', () => {
  assert.equal(normalizeBaseUrl('http://localhost:8787/'), 'http://localhost:8787');
  assert.equal(normalizeBaseUrl('localhost:8787'), 'http://localhost:8787');
  assert.equal(normalizeBaseUrl('https://api.ejemplo.com/v1/'), 'https://api.ejemplo.com/v1');
  assert.throws(() => normalizeBaseUrl(''));
  assert.throws(() => normalizeBaseUrl('ftp://ejemplo.com'));
  assert.throws(() => normalizeBaseUrl('http://user:pass@ejemplo.com'));
  assert.equal(normalizeUrl('ejemplo.com/x'), 'https://ejemplo.com/x');
  assert.equal(normalizeUrl('https://ejemplo.com'), 'https://ejemplo.com/');
  assert.equal(normalizeUrl(''), '');
  assert.throws(() => normalizeUrl('javascript:alert(1)'));
  assert.throws(() => normalizeUrl('http://'));
  assert.equal(safeExternalUrl('ejemplo.com'), 'https://ejemplo.com/');
  assert.equal(safeExternalUrl('not-a-url'), null);
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(displayUrl('https://www.ejemplo.com/algo/'), 'ejemplo.com/algo');
  assert.equal(displayUrl('https://ejemplo.com/'), 'ejemplo.com');
});

test('resúmenes mensuales, rachas y orden', () => {
  const entries = [
    { id: 2, date: '2026-10-02', year: 2026, month: 10, type: 'Listening', source: 'Serie', content: 'The Office', duration: '0:30:00', note: '', url: '', area: 'ingles' },
    { id: 3, date: '2026-10-02', year: 2026, month: 10, type: 'Vocabulary', source: 'Anki', content: 'Refold', duration: '0:01:00', note: '', url: '', area: 'ingles' },
    { id: 4, date: '2026-10-03', year: 2026, month: 10, type: 'Ejercicio', source: 'Gym', content: 'Full body', duration: '', note: '', url: '', area: 'ejercicio' },
    { id: 5, date: '2026-10-04', year: 2026, month: 10, type: 'Listening', source: 'Movie', content: 'The Matrix', duration: '0:28:20', note: 'Nota', url: '', area: 'ingles' },
    { id: 6, date: '2026-09-15T03:00:00.000Z', year: 2026, month: 9, type: 'Listening', source: 'YT', content: 'POST test', duration: '0:10:00', note: '', url: '', area: 'ingles' },
  ];

  const october = computeMonthSummary(entries, '2026-10');
  assert.equal(october.sessions, 4);
  assert.equal(october.totalSeconds, 30 * 60 + 60 + 28 * 60 + 20);
  assert.equal(october.activeDays, 3);
  assert.equal(october.bestStreak, 3);
  assert.equal(october.byType.Listening, 2);
  assert.equal(october.byType.Vocabulary, 1);
  assert.equal(october.byType.Ejercicio, 1);
  assert.equal(october.byType.Reading, undefined);
  assert.equal(october.byDay['2026-10-02'].sessions, 2);

  const september = computeMonthSummary(entries, '2026-09');
  assert.equal(september.sessions, 1);
  assert.equal(september.totalSeconds, 600);
  assert.equal(september.bestStreak, 1);

  const empty = computeMonthSummary(entries, '2026-12');
  assert.equal(empty.sessions, 0);
  assert.equal(empty.totalSeconds, 0);
  assert.equal(empty.bestStreak, 0);
  assert.deepEqual(empty.byType, {});

  assert.equal(maxConsecutiveDays([1, 2, 3, 7, 8]), 3);
  assert.equal(maxConsecutiveDays([]), 0);
  assert.equal(maxConsecutiveDays([5]), 1);

  const sorted = sortEntriesDesc(entries);
  assert.deepEqual(sorted.map((e) => e.id), [5, 4, 3, 2, 6]);
  assert.equal(entries[0].id, 2, 'no muta el arreglo original');

  assert.equal(formatEntryDuration(entries[0]), '30 min');
  assert.equal(formatEntryDuration({ duration: '1:05:30' }), '1 h 5 min 30 s');
  assert.equal(formatEntryDuration({ duration: '' }), 'Sin tiempo');
  assert.equal(formatEntryDuration({ duration: 'raro' }), 'raro');
  assert.equal(entrySeconds({ duration: '0:28:20' }), 1700);
});

test('comparación de meses', () => {
  assert.match(monthComparisonText(3600, 1800, '2026-09'), /30 min más que en septiembre/);
  assert.match(monthComparisonText(1800, 3600, '2026-09'), /30 min menos que en septiembre/);
  assert.match(monthComparisonText(3600, 3600, '2026-09'), /Mismo tiempo/);
  assert.match(monthComparisonText(0, 0, '2026-09'), /Sin registros/);
  assert.match(monthComparisonText(600, 0, '2026-09'), /septiembre quedó sin registros/);
});
