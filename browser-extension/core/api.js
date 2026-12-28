import { normalizeBaseUrl, monthKeyFromDate } from './util.js';

export class ApiError extends Error {
  constructor(message, { status = 0, details = null, userMessage = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.userMessage = userMessage;
  }
}

const NETWORK_MESSAGE = 'No se pudo conectar con la API. Revisa la URL y que el servidor esté disponible.';

function normalizeEntry(raw) {
  const entry = raw && typeof raw === 'object' ? raw : {};
  const date = String(entry.date ?? '');
  const derivedMonth = monthKeyFromDate(date);
  const [derivedYear, derivedMonthNumber] = derivedMonth ? derivedMonth.split('-').map(Number) : [null, null];
  return {
    id: entry.id,
    date,
    year: Number.isInteger(Number(entry.year)) && entry.year !== null && entry.year !== '' ? Number(entry.year) : derivedYear,
    month: Number.isInteger(Number(entry.month)) && entry.month !== null && entry.month !== '' ? Number(entry.month) : derivedMonthNumber,
    type: String(entry.type ?? ''),
    source: String(entry.source ?? ''),
    content: String(entry.content ?? ''),
    duration: String(entry.duration ?? ''),
    note: String(entry.note ?? ''),
    url: String(entry.url ?? ''),
    area: String(entry.area ?? ''),
  };
}

async function parseJsonResponse(response) {
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const message = data && typeof data.error === 'string' && data.error
      ? data.error
      : `Error ${response.status}`;
    throw new ApiError(message, { status: response.status, details: data });
  }
  return data;
}

function translateBadRequest(message) {
  const text = String(message ?? '');
  const labels = {
    date: 'fecha',
    type: 'tipo',
    source: 'fuente',
    content: 'contenido',
    duration: 'duración',
    note: 'nota',
    url: 'enlace',
    area: 'área',
  };
  let match = /Field '(\w+)' is required/i.exec(text);
  if (match) return `Falta completar el campo ${labels[match[1]] || match[1]}.`;
  match = /Field '(\w+)' must be a string/i.exec(text);
  if (match) return `El campo ${labels[match[1]] || match[1]} no es válido.`;
  if (/Field 'area' must be one of/i.test(text)) {
    return 'El área debe ser Inglés, Ejercicio o Matemática.';
  }
  if (/Field 'date' must be a valid date/i.test(text)) {
    return 'La fecha no es válida. Usa el formato AAAA-MM-DD.';
  }
  return `La API rechazó los datos: ${text}`;
}

export function friendlyApiError(error, { mode = 'key' } = {}) {
  if (error instanceof ApiError) {
    if (error.userMessage) return error.userMessage;
    if (error.status === 0) return NETWORK_MESSAGE;
    if (error.status === 401) {
      if (mode === 'login') return 'Usuario o contraseña incorrectos.';
      return 'La API key no es válida o fue revocada.';
    }
    if (error.status === 403) {
      return 'La API rechazó la solicitud (403). Revisa la URL y que la key tenga permisos.';
    }
    if (error.status === 404) {
      return mode === 'delete'
        ? 'La sesión ya no existe. Actualiza la lista.'
        : 'No se encontró el recurso en la API (404).';
    }
    if (error.status === 400) {
      return translateBadRequest(error.details?.error || error.message);
    }
    if (error.status >= 500) {
      return 'La API tuvo un error interno. Intenta de nuevo en unos momentos.';
    }
    return `La API respondió con un error (${error.status}).`;
  }
  if (error instanceof TypeError) return NETWORK_MESSAGE;
  return error?.message || 'Ocurrió un error inesperado.';
}

export function isUnauthorized(error) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export function createApi(settings) {
  const baseUrl = normalizeBaseUrl(settings?.baseUrl);
  const apiKey = String(settings?.apiKey ?? '').trim();

  async function request(method, path, { body, auth = true, credentials = 'omit' } = {}) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && apiKey) headers.Authorization = `Bearer ${apiKey}`;

    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        credentials,
      });
    } catch (cause) {
      throw new ApiError('network', { status: 0, details: cause });
    }
    return parseJsonResponse(response);
  }

  return {
    baseUrl,
    async getEntries() {
      const data = await request('GET', '/entries');
      if (!Array.isArray(data)) {
        throw new ApiError('La API no devolvió una lista de sesiones.', {
          status: 500,
          userMessage: 'La API respondió con un formato inesperado.',
        });
      }
      return data.map(normalizeEntry);
    },
    async createEntry(payload) {
      const data = await request('POST', '/entries', { body: payload });
      return normalizeEntry(data);
    },
    async updateEntry(id, payload) {
      const data = await request('PATCH', `/entries/${encodeURIComponent(id)}`, { body: payload });
      return normalizeEntry(data);
    },
    async deleteEntry(id) {
      return request('DELETE', `/entries/${encodeURIComponent(id)}`);
    },
  };
}

export async function testConnection(baseUrlInput, apiKey) {
  const client = createApi({ baseUrl: baseUrlInput, apiKey });
  return client.getEntries();
}

export async function loginAndCreateKey(baseUrlInput, username, password) {
  const baseUrl = normalizeBaseUrl(baseUrlInput);

  async function post(path, body) {
    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (cause) {
      throw new ApiError('network', { status: 0, details: cause });
    }
    return parseJsonResponse(response);
  }

  let login;
  try {
    login = await post('/auth/login', { username, password });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new ApiError('Usuario o contraseña incorrectos.', {
        status: 401,
        userMessage: 'Usuario o contraseña incorrectos.',
      });
    }
    throw error;
  }

  let created;
  try {
    created = await post('/auth/keys', { name: 'Extensión Firefox · Bitácora' });
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      const message = 'No se pudo crear la API key con la sesión iniciada. Genera una key desde la app o con curl y pégala en el campo de API key.';
      throw new ApiError(message, { status: error.status, userMessage: message });
    }
    throw error;
  }

  if (!created || typeof created.key !== 'string' || !created.key) {
    throw new ApiError('La API no devolvió una API key.', {
      status: 500,
      userMessage: 'La API no devolvió una API key.',
    });
  }

  return {
    key: created.key,
    id: created.id ?? null,
    name: created.name ?? '',
    username: String(login?.username ?? username ?? ''),
  };
}
