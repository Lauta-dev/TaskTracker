import { normalizeUrl, parseDuration } from './util.js';

const YOUTUBE_ID_RE = /^[\w-]{11}$/;

export class MetadataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MetadataError';
  }
}

function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function parseYouTubeId(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_RE.test(id) ? id : null;
  }
  if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) {
    return null;
  }
  if (url.pathname === '/watch') {
    const id = url.searchParams.get('v') || '';
    return YOUTUBE_ID_RE.test(id) ? id : null;
  }
  const match = /^\/(?:shorts|embed|live|v)\/([\w-]{11})(?:[/?]|$)/.exec(url.pathname);
  return match ? match[1] : null;
}

export function youTubeWatchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  trade: '™',
  iexcl: '¡',
  iquest: '¿',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  uuml: 'ü',
  Uuml: 'Ü',
  agrave: 'à',
  egrave: 'è',
  ograve: 'ò',
  auml: 'ä',
  ouml: 'ö',
  acirc: 'â',
  ecirc: 'ê',
  ocirc: 'ô',
  ccedil: 'ç',
  middot: '·',
  bull: '•',
  deg: '°',
  euro: '€',
  pound: '£',
  times: '×',
  divide: '÷',
  shy: '',
};

export function decodeHtmlEntities(value) {
  return String(value ?? '').replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (whole, body) => {
    if (body[0] === '#') {
      const hex = body[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, body)
      ? NAMED_ENTITIES[body]
      : whole;
  });
}

// ISO 8601: PT1H2M3S, PT45S, P1DT2H...
export function parseIsoDuration(value) {
  const match = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i
    .exec(String(value ?? '').trim());
  if (!match) return null;
  if (!match.slice(1).some((part) => part !== undefined)) return null;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const minutes = Number(match[3] || 0);
  const seconds = Number(match[4] || 0);
  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.round(total);
}

// Duraciones típicas en metadatos: "213" (segundos), "PT3M33S", "3:33".
export function parseMetaDuration(value) {
  const raw = cleanText(decodeHtmlEntities(value));
  if (!raw) return null;
  if (/^P/i.test(raw)) return parseIsoDuration(raw);
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    const seconds = Math.round(Number(raw));
    return seconds > 0 ? seconds : null;
  }
  if (/^\d{1,3}(?::\d{2}){1,2}$/.test(raw) || /^\d+(?:[.,]\d+)?\s*(?:horas?|hrs?|h|minutos?|mins?|min|m|segundos?|segs?|seg|s)\b/i.test(raw)) {
    const seconds = parseDuration(raw);
    return seconds !== null && seconds > 0 ? seconds : null;
  }
  return null;
}

function parseTagAttributes(tag) {
  const attrs = {};
  const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRe.exec(tag))) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = cleanText(decodeHtmlEntities(value));
  }
  return attrs;
}

// Lee título, sitio y duración de una página HTML sin ejecutar scripts.
export function parsePageMetadata(html, url = '') {
  const text = String(html ?? '');
  const metas = {};
  const metaRe = /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  let tagMatch;
  while ((tagMatch = metaRe.exec(text))) {
    const attrs = parseTagAttributes(tagMatch[0]);
    const keys = [attrs.property, attrs.name, attrs.itemprop]
      .filter(Boolean)
      .map((key) => key.toLowerCase());
    if (!attrs.content) continue;
    for (const key of keys) {
      if (!(key in metas)) metas[key] = attrs.content;
    }
  }

  let title = metas['og:title'] || metas['twitter:title'] || metas.title || '';
  if (!title) {
    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(text);
    if (titleMatch) title = cleanText(decodeHtmlEntities(titleMatch[1].replace(/<[^>]*>/g, '')));
  }
  title = cleanText(title);

  const siteName = cleanText(metas['og:site_name'] || metas['application-name'] || '');

  let durationSeconds = null;
  for (const key of ['og:video:duration', 'video:duration', 'duration']) {
    if (!(key in metas)) continue;
    const parsed = parseMetaDuration(metas[key]);
    if (parsed) {
      durationSeconds = parsed;
      break;
    }
  }
  if (!durationSeconds) {
    const jsonLd = /"duration"\s*:\s*"([^"]+)"/.exec(text);
    if (jsonLd) durationSeconds = parseMetaDuration(jsonLd[1]);
  }

  return {
    title,
    siteName,
    durationSeconds,
    url: String(url || ''),
  };
}

function fetchSignal() {
  try {
    return AbortSignal.timeout(9000);
  } catch {
    return undefined;
  }
}

function stripYouTubeSuffix(title) {
  return cleanText(String(title ?? '').replace(/\s*-\s*YouTube\s*$/i, ''));
}

async function fetchYouTubeMetadata(videoId) {
  const watchUrl = youTubeWatchUrl(videoId);
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
  const signal = fetchSignal();
  const [oembedResult, pageResult] = await Promise.allSettled([
    fetch(oembedUrl, {
      credentials: 'omit',
      redirect: 'follow',
      signal,
      headers: { Accept: 'application/json' },
    }),
    fetch(`${watchUrl}&hl=es&persist_hl=1`, {
      credentials: 'omit',
      redirect: 'follow',
      signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.7',
      },
    }),
  ]);

  let title = '';
  let author = '';
  let durationSeconds = null;

  if (oembedResult.status === 'fulfilled' && oembedResult.value.ok) {
    try {
      const data = await oembedResult.value.json();
      if (typeof data?.title === 'string') title = cleanText(data.title);
      if (typeof data?.author_name === 'string') author = cleanText(data.author_name);
    } catch {
      // Si oEmbed falla, la página del video puede aportar los datos.
    }
  }

  if (pageResult.status === 'fulfilled' && pageResult.value.ok) {
    try {
      const html = await pageResult.value.text();
      const lengthMatch = /"lengthSeconds":"(\d+)"/.exec(html);
      if (lengthMatch) {
        const seconds = Number(lengthMatch[1]);
        if (Number.isFinite(seconds) && seconds > 0) durationSeconds = seconds;
      }
      if (!title) {
        const pageMeta = parsePageMetadata(html, watchUrl);
        title = stripYouTubeSuffix(pageMeta.title);
      }
      if (!author) {
        const authorMatch = /"author":"((?:[^"\\]|\\.)*)"/.exec(html);
        if (authorMatch) {
          try {
            author = cleanText(JSON.parse(`"${authorMatch[1]}"`));
          } catch {
            // El autor es opcional.
          }
        }
      }
    } catch {
      // La duración es opcional; oEmbed puede bastar.
    }
  }

  if (!title && !durationSeconds) {
    throw new MetadataError('No se pudieron obtener los datos de este video de YouTube.');
  }
  return {
    provider: 'youtube',
    content: title,
    author,
    siteName: 'YouTube',
    durationSeconds,
    source: 'YouTube',
  };
}

async function fetchGenericMetadata(url) {
  let response;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      redirect: 'follow',
      signal: fetchSignal(),
      headers: {
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.7',
      },
    });
  } catch {
    throw new MetadataError('No se pudo leer el enlace. Revisa que sea accesible o permite el acceso a ese dominio.');
  }
  if (!response.ok) {
    throw new MetadataError(`El enlace respondió con un error (${response.status}).`);
  }
  const type = String(response.headers.get('content-type') || '').toLowerCase();
  if (type && !type.includes('html') && !type.includes('xml') && !type.includes('text/plain')) {
    throw new MetadataError('El enlace no es una página HTML.');
  }
  const html = await response.text();
  const meta = parsePageMetadata(html, response.url || url);
  if (!meta.title && !meta.durationSeconds) {
    throw new MetadataError('No se encontraron datos para completar en esa página.');
  }
  return {
    provider: 'generic',
    content: meta.title,
    author: meta.siteName,
    siteName: meta.siteName,
    durationSeconds: meta.durationSeconds,
    source: 'Artículo',
  };
}

export async function fetchUrlMetadata(rawUrl) {
  const url = normalizeUrl(rawUrl);
  const youtubeId = parseYouTubeId(url);
  if (youtubeId) return fetchYouTubeMetadata(youtubeId);
  return fetchGenericMetadata(url);
}
