import { fetchUrlMetadata, parseYouTubeId } from '@ext/core/metadata.js';

// Contrato de src/yt.js para EnglishForm; el popup gestiona el autocompletado
// propio (con permisos y sin sobrescribir Tipo), pero el adaptador queda
// disponible si EnglishForm llegara a invocarlo.
export { parseYouTubeId };

export async function fetchVideoInfo(url) {
  const meta = await fetchUrlMetadata(url);
  return {
    title: meta.content || '',
    minutes: meta.durationSeconds ? Math.floor(meta.durationSeconds / 60) : 0,
  };
}
