import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ApiError,
  createApi,
  friendlyApiError,
  isUnauthorized,
  loginAndCreateKey,
  testConnection,
} from '../core/api.js';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function withFetch(t, handler) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  t.after(() => {
    globalThis.fetch = original;
  });
}

test('createApi normaliza la URL base y exige una URL válida', () => {
  const api = createApi({ baseUrl: 'http://localhost:8787/', apiKey: ' k1 ' });
  assert.equal(api.baseUrl, 'http://localhost:8787');
  assert.throws(() => createApi({ baseUrl: 'ftp://ejemplo.com', apiKey: 'k' }));
  assert.throws(() => createApi({ baseUrl: '', apiKey: 'k' }));
});

test('createApi hace CRUD con Bearer, JSON y normaliza entradas', async (t) => {
  const calls = [];
  const responses = [
    jsonResponse(200, [
      {
        id: 2,
        date: '2026-10-02',
        type: 'Listening',
        source: 'Serie',
        content: 'The Office',
        duration: '0:30:00',
        note: '',
        url: '',
        area: 'ingles',
      },
      {
        id: 6,
        date: '2026-09-15T03:00:00.000Z',
        year: 2026,
        month: 9,
        type: 'Listening',
        source: 'YT',
        content: 'POST test',
        duration: '0:10:00',
        note: null,
        url: undefined,
        area: 'ingles',
      },
    ]),
    jsonResponse(201, {
      id: 10,
      date: '2026-12-25',
      year: 2026,
      month: 12,
      type: 'Reading',
      source: 'Libro',
      content: 'Capítulo 1',
      duration: '0:45:00',
      note: 'nota',
      url: 'https://ejemplo.com',
      area: 'ingles',
    }),
    jsonResponse(200, {
      id: 10,
      date: '2026-12-25',
      year: 2026,
      month: 12,
      type: 'Reading',
      source: 'Libro',
      content: 'Capítulo 2',
      duration: '1:00:00',
      note: '',
      url: '',
      area: 'ingles',
    }),
    jsonResponse(200, { deleted: 10 }),
  ];
  const queued = [...responses];

  withFetch(t, async (url, options) => {
    calls.push({ url, options });
    return queued.shift();
  });

  const api = createApi({ baseUrl: 'http://localhost:8787/', apiKey: 'clave-prueba' });

  const entries = await api.getEntries();
  assert.equal(entries.length, 2);
  assert.equal(entries[0].year, 2026);
  assert.equal(entries[0].month, 10);
  assert.equal(entries[0].duration, '0:30:00');
  assert.equal(entries[1].year, 2026);
  assert.equal(entries[1].month, 9);
  assert.equal(entries[1].note, '');
  assert.equal(entries[1].url, '');

  const payload = {
    date: '2026-12-25',
    type: 'Reading',
    source: 'Libro',
    content: 'Capítulo 1',
    duration: '0:45:00',
    note: 'nota',
    url: 'https://ejemplo.com',
    area: 'ingles',
  };
  const created = await api.createEntry(payload);
  assert.equal(created.id, 10);
  assert.equal(created.content, 'Capítulo 1');

  const updated = await api.updateEntry(10, { ...payload, content: 'Capítulo 2', duration: '1:00:00', url: '' });
  assert.equal(updated.content, 'Capítulo 2');

  const deleted = await api.deleteEntry(10);
  assert.deepEqual(deleted, { deleted: 10 });

  assert.equal(calls.length, 4);
  assert.equal(calls[0].url, 'http://localhost:8787/entries');
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.body, undefined);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer clave-prueba');
  assert.equal(calls[0].options.headers.Accept, 'application/json');

  assert.equal(calls[1].url, 'http://localhost:8787/entries');
  assert.equal(calls[1].options.method, 'POST');
  assert.equal(calls[1].options.headers['Content-Type'], 'application/json');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer clave-prueba');
  assert.deepEqual(JSON.parse(calls[1].options.body), payload);

  assert.equal(calls[2].url, 'http://localhost:8787/entries/10');
  assert.equal(calls[2].options.method, 'PATCH');
  assert.equal(JSON.parse(calls[2].options.body).content, 'Capítulo 2');

  assert.equal(calls[3].url, 'http://localhost:8787/entries/10');
  assert.equal(calls[3].options.method, 'DELETE');
  assert.equal(calls[3].options.body, undefined);
});

test('createApi rechaza respuestas que no son listas y soporta rutas base con prefijo', async (t) => {
  const calls = [];
  withFetch(t, async (url, options) => {
    calls.push({ url, options });
    return jsonResponse(200, { ok: true });
  });
  const api = createApi({ baseUrl: 'https://api.ejemplo.com/v1/', apiKey: 'k' });
  await assert.rejects(() => api.getEntries(), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 500);
    assert.equal(friendlyApiError(error), 'La API respondió con un formato inesperado.');
    return true;
  });
  assert.equal(calls[0].url, 'https://api.ejemplo.com/v1/entries');
});

test('friendlyApiError traduce estados y validaciones habituales', () => {
  const unauthorized = new ApiError('Unauthorized', { status: 401 });
  assert.equal(isUnauthorized(unauthorized), true);
  assert.equal(isUnauthorized(new ApiError('x', { status: 403 })), true);
  assert.equal(isUnauthorized(new ApiError('x', { status: 400 })), false);
  assert.equal(friendlyApiError(unauthorized), 'La API key no es válida o fue revocada.');
  assert.equal(friendlyApiError(unauthorized, { mode: 'login' }), 'Usuario o contraseña incorrectos.');
  assert.match(friendlyApiError(new ApiError('Forbidden', { status: 403 })), /403/);
  assert.equal(
    friendlyApiError(new ApiError('Not found', { status: 404 }), { mode: 'delete' }),
    'La sesión ya no existe. Actualiza la lista.',
  );
  assert.match(friendlyApiError(new ApiError('Not found', { status: 404 })), /404/);
  assert.match(friendlyApiError(new ApiError('boom', { status: 500 })), /error interno/);
  assert.match(friendlyApiError(new ApiError('raro', { status: 418 })), /418/);

  const badField = (message) => friendlyApiError(new ApiError(message, { status: 400, details: { error: message } }));
  assert.equal(badField("Field 'source' is required"), 'Falta completar el campo fuente.');
  assert.equal(badField("Field 'type' is required"), 'Falta completar el campo tipo.');
  assert.equal(badField("Field 'content' is required"), 'Falta completar el campo contenido.');
  assert.equal(badField("Field 'area' must be a string"), 'El campo área no es válido.');
  assert.equal(
    badField("Field 'area' must be one of: ingles, ejercicio, matematica"),
    'El área debe ser Inglés, Ejercicio o Matemática.',
  );
  assert.equal(
    badField("Field 'date' must be a valid date (YYYY-MM-DD)"),
    'La fecha no es válida. Usa el formato AAAA-MM-DD.',
  );
  assert.match(badField('Otro error'), /La API rechazó los datos: Otro error/);

  const userMessage = new ApiError('x', { status: 401, userMessage: 'Mensaje propio.' });
  assert.equal(friendlyApiError(userMessage), 'Mensaje propio.');
  assert.match(friendlyApiError(new ApiError('network', { status: 0 })), /No se pudo conectar/);
  assert.match(friendlyApiError(new TypeError('Failed to fetch')), /No se pudo conectar/);
  assert.equal(friendlyApiError(new Error('inesperado')), 'inesperado');
});

test('createApi convierte fallos de red en ApiError de estado 0', async (t) => {
  withFetch(t, async () => {
    throw new TypeError('Failed to fetch');
  });
  const api = createApi({ baseUrl: 'http://localhost:8787', apiKey: 'k' });
  await assert.rejects(() => api.getEntries(), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 0);
    assert.equal(error.message, 'network');
    return true;
  });
});

test('testConnection devuelve las entradas y propaga errores de la API', async (t) => {
  let calls = 0;
  withFetch(t, async () => {
    calls += 1;
    if (calls === 1) return jsonResponse(200, []);
    return jsonResponse(401, { error: 'Unauthorized' });
  });
  assert.deepEqual(await testConnection('http://localhost:8787/', 'k'), []);
  await assert.rejects(
    () => testConnection('http://localhost:8787', 'mala'),
    (error) => error instanceof ApiError && error.status === 401,
  );
});

test('loginAndCreateKey inicia sesión con cookie y crea la key', async (t) => {
  const calls = [];
  withFetch(t, async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/auth/login')) return jsonResponse(200, { ok: true, username: 'lautaro' });
    if (url.endsWith('/auth/keys')) {
      return jsonResponse(201, { id: 21, name: 'Extensión Firefox · Bitácora', key: 'nueva-key' });
    }
    return jsonResponse(404, { error: 'Not found' });
  });

  const created = await loginAndCreateKey('http://localhost:8787/', 'lautaro', 'secreto');
  assert.deepEqual(created, { key: 'nueva-key', id: 21, name: 'Extensión Firefox · Bitácora', username: 'lautaro' });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'http://localhost:8787/auth/login');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.credentials, 'include');
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].options.body), { username: 'lautaro', password: 'secreto' });
  assert.equal(calls[1].url, 'http://localhost:8787/auth/keys');
  assert.equal(calls[1].options.method, 'POST');
  assert.equal(calls[1].options.credentials, 'include');
  assert.deepEqual(JSON.parse(calls[1].options.body), { name: 'Extensión Firefox · Bitácora' });
});

test('loginAndCreateKey usa el usuario ingresado si la respuesta no lo trae', async (t) => {
  withFetch(t, async (url) => {
    if (url.endsWith('/auth/login')) return jsonResponse(200, { ok: true });
    return jsonResponse(201, { id: 22, key: 'otra-key', name: 'x' });
  });
  const created = await loginAndCreateKey('http://localhost:8787', 'lautaro', 'secreto');
  assert.equal(created.username, 'lautaro');
  assert.equal(created.name, 'x');
});

test('loginAndCreateKey explica errores de credenciales y de creación de key', async (t) => {
  let calls = 0;
  withFetch(t, async (url) => {
    calls += 1;
    if (url.endsWith('/auth/login')) return jsonResponse(401, { error: 'Invalid username or password' });
    return jsonResponse(500, { error: 'Unexpected' });
  });
  await assert.rejects(
    () => loginAndCreateKey('http://localhost:8787', 'lautaro', 'mala'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 401);
      assert.equal(error.userMessage, 'Usuario o contraseña incorrectos.');
      return true;
    },
  );
  assert.equal(calls, 1, 'no debe pedir la key si el login falló');

  let call = 0;
  withFetch(t, async (url) => {
    call += 1;
    if (url.endsWith('/auth/login')) return jsonResponse(200, { ok: true });
    return jsonResponse(403, { error: 'Forbidden' });
  });
  await assert.rejects(
    () => loginAndCreateKey('http://localhost:8787', 'lautaro', 'secreto'),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 403);
      assert.match(error.userMessage, /No se pudo crear la API key/);
      return true;
    },
  );
  assert.equal(call, 2);

  withFetch(t, async (url) => {
    if (url.endsWith('/auth/login')) return jsonResponse(200, { ok: true });
    return jsonResponse(201, { id: 1, name: 'sin key' });
  });
  await assert.rejects(
    () => loginAndCreateKey('http://localhost:8787', 'lautaro', 'secreto'),
    (error) => error instanceof ApiError && error.status === 500 && error.userMessage === 'La API no devolvió una API key.',
  );

  withFetch(t, async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(
    () => loginAndCreateKey('http://localhost:8787', 'lautaro', 'secreto'),
    (error) => error instanceof ApiError && error.status === 0,
  );
});
