import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MetadataError,
  decodeHtmlEntities,
  fetchUrlMetadata,
  parseIsoDuration,
  parseMetaDuration,
  parsePageMetadata,
  parseYouTubeId,
  youTubeWatchUrl,
} from '../core/metadata.js';

test('parseYouTubeId reconoce formatos habituales', () => {
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtube.com/watch?v=dQw4w9WgXcQ&t=90s'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://music.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://www.youtube.com/live/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=corto'), null);
  assert.equal(parseYouTubeId('https://www.youtube.com/@canal'), null);
  assert.equal(parseYouTubeId('https://example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseYouTubeId('javascript:alert(1)'), null);
  assert.equal(parseYouTubeId('no-es-url'), null);
  assert.equal(youTubeWatchUrl('dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});

test('decodeHtmlEntities soporta nombradas y numéricas', () => {
  assert.equal(decodeHtmlEntities('Tom &amp; Jerry'), 'Tom & Jerry');
  assert.equal(decodeHtmlEntities('&quot;Hola&quot; &lt;mundo&gt;'), '"Hola" <mundo>');
  assert.equal(decodeHtmlEntities('caf&#233; &#x1F600;'), 'café 😀');
  assert.equal(decodeHtmlEntities('&desconocida; &amp;'), '&desconocida; &');
  assert.equal(decodeHtmlEntities(null), '');
  assert.equal(decodeHtmlEntities('&copy; 2026 &mdash; guion'), '© 2026 — guion');
});

test('duraciones ISO 8601 y de metadatos', () => {
  assert.equal(parseIsoDuration('PT45S'), 45);
  assert.equal(parseIsoDuration('PT3M33S'), 213);
  assert.equal(parseIsoDuration('PT1H2M3S'), 3723);
  assert.equal(parseIsoDuration('P1DT2H'), 26 * 3600);
  assert.equal(parseIsoDuration('P'), null);
  assert.equal(parseIsoDuration('PT0S'), null);
  assert.equal(parseIsoDuration('213'), null);
  assert.equal(parseMetaDuration('213'), 213);
  assert.equal(parseMetaDuration('213.4'), 213);
  assert.equal(parseMetaDuration('PT3M33S'), 213);
  assert.equal(parseMetaDuration('3:33'), 213);
  assert.equal(parseMetaDuration('1:02:03'), 3723);
  assert.equal(parseMetaDuration('45 min'), 45 * 60);
  assert.equal(parseMetaDuration('0'), null);
  assert.equal(parseMetaDuration('-5'), null);
  assert.equal(parseMetaDuration('raro'), null);
  assert.equal(parseMetaDuration(''), null);
});

test('parsePageMetadata lee Open Graph, título y duración', () => {
  const html = `<!doctype html><html><head>
    <title>Página de ejemplo</title>
    <meta content="Título &amp; Open Graph" property="og:title">
    <meta name="og:site_name" content="Ejemplo">
    <meta property="og:video:duration" content="213">
  </head><body></body></html>`;
  const meta = parsePageMetadata(html, 'https://example.com/a');
  assert.deepEqual(meta, {
    title: 'Título & Open Graph',
    siteName: 'Ejemplo',
    durationSeconds: 213,
    url: 'https://example.com/a',
  });

  const fallback = parsePageMetadata('<html><head><title> Sólo título </title></head></html>');
  assert.equal(fallback.title, 'Sólo título');
  assert.equal(fallback.durationSeconds, null);

  const noTitle = parsePageMetadata('<html><head><meta name="description" content="x"></head></html>');
  assert.equal(noTitle.title, '');
  assert.equal(noTitle.durationSeconds, null);

  const attrOrder = parsePageMetadata('<meta content="PT1M5S" property="duration">');
  assert.equal(attrOrder.durationSeconds, 65);

  const htmlWithEntities = parsePageMetadata('<title>A &amp; B &#8211; C</title>');
  assert.equal(htmlWithEntities.title, 'A & B – C');
});

function withFetch(t, handler) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  t.after(() => {
    globalThis.fetch = original;
  });
}

test('fetchUrlMetadata obtiene datos de YouTube con oEmbed y duración de la página', async (t) => {
  const calls = [];
  withFetch(t, async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/oembed')) {
      return new Response(JSON.stringify({ title: 'Clase de inglés', author_name: 'Canal' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('"lengthSeconds":"213"', { status: 200 });
  });

  const meta = await fetchUrlMetadata('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ&format=json');
  assert.equal(calls[1].url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&hl=es&persist_hl=1');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.deepEqual(meta, {
    provider: 'youtube',
    content: 'Clase de inglés',
    author: 'Canal',
    siteName: 'YouTube',
    durationSeconds: 213,
    source: 'YouTube',
  });
});

test('fetchUrlMetadata tolera que falle oEmbed y usa la página de YouTube', async (t) => {
  withFetch(t, async (url) => {
    if (String(url).includes('/oembed')) throw new TypeError('red');
    return new Response(
      '<html><head><title>Video genial - YouTube</title><meta property="og:title" content="Video genial"></head>' +
      '<script>var x = {"lengthSeconds":"95"};</script></html>',
      { status: 200 },
    );
  });

  const meta = await fetchUrlMetadata('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(meta.content, 'Video genial');
  assert.equal(meta.durationSeconds, 95);
  assert.equal(meta.source, 'YouTube');
});

test('fetchUrlMetadata falla con MetadataError si YouTube no aporta nada', async (t) => {
  withFetch(t, async () => new Response('', { status: 503 }));
  await assert.rejects(
    fetchUrlMetadata('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    (error) => error instanceof MetadataError && /YouTube/.test(error.message),
  );
});

test('fetchUrlMetadata lee páginas genéricas y explica errores', async (t) => {
  withFetch(t, async () => new Response(
    '<html><head><meta property="og:title" content="Receta de pasta"><meta property="og:site_name" content="Cocina"></head></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  ));
  const meta = await fetchUrlMetadata('https://cocina.example/receta');
  assert.deepEqual(meta, {
    provider: 'generic',
    content: 'Receta de pasta',
    author: 'Cocina',
    siteName: 'Cocina',
    durationSeconds: null,
    source: 'Artículo',
  });

  withFetch(t, async () => new Response('no soy html', {
    status: 200,
    headers: { 'Content-Type': 'application/pdf' },
  }));
  await assert.rejects(fetchUrlMetadata('https://cocina.example/doc.pdf'), MetadataError);

  withFetch(t, async () => new Response('error', { status: 500 }));
  await assert.rejects(fetchUrlMetadata('https://cocina.example/error'), /error \(500\)/);

  withFetch(t, async () => new Response('<html><head></head></html>', { status: 200 }));
  await assert.rejects(fetchUrlMetadata('https://cocina.example/vacia'), /No se encontraron datos/);

  withFetch(t, async () => {
    throw new TypeError('network');
  });
  await assert.rejects(fetchUrlMetadata('https://cocina.example/caida'), /No se pudo leer el enlace/);

  await assert.rejects(fetchUrlMetadata('javascript:alert(1)'), /URL|url|inválida|Enlace/i);
});
