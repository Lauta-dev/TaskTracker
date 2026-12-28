import { parseYouTubeId } from './metadata.js';
import { normalizeBaseUrl, normalizeUrl } from './util.js';

// Hosts cubiertos por host_permissions: no requieren pedir permiso en tiempo de ejecución.
const PREGRANTED_PATTERNS = new Set([
  'http://localhost/*',
  'http://127.0.0.1/*',
  'https://localhost/*',
  'https://127.0.0.1/*',
  'https://www.youtube.com/*',
]);

// Los permisos de Firefox se piden por origen sin puerto ni ruta.
// Cualquier variante de URL de YouTube se cubre con el permiso de www.youtube.com.
export function originPatternForUrl(rawUrl) {
  const normalized = normalizeUrl(rawUrl);
  if (parseYouTubeId(normalized)) return 'https://www.youtube.com/*';
  const url = new URL(normalized);
  return `${url.protocol}//${url.hostname}/*`;
}

export function originPatternForBaseUrl(baseUrl) {
  return originPatternForUrl(normalizeBaseUrl(baseUrl));
}

function requestPattern(pattern) {
  if (PREGRANTED_PATTERNS.has(pattern)) return Promise.resolve(true);
  const permissions = globalThis.browser?.permissions;
  if (!permissions?.request) {
    return Promise.resolve(false);
  }
  return permissions.request({ origins: [pattern] })
    .then((granted) => Boolean(granted))
    .catch(() => false);
}

async function hasPatternPermission(pattern) {
  if (PREGRANTED_PATTERNS.has(pattern)) return true;
  try {
    return await globalThis.browser.permissions.contains({ origins: [pattern] });
  } catch {
    return false;
  }
}

// Importante: debe invocarse sincrónicamente desde un handler de clic/enter
// para que Firefox lo considere una acción de usuario.
export function requestHostPermissionForUrl(rawUrl) {
  let pattern;
  try {
    pattern = originPatternForUrl(rawUrl);
  } catch (error) {
    return Promise.reject(error);
  }
  return requestPattern(pattern);
}

// Importante: debe invocarse sincrónicamente desde un handler de clic/enter
// para que Firefox lo considere una acción de usuario.
export function requestHostPermission(baseUrl) {
  let pattern;
  try {
    pattern = originPatternForBaseUrl(baseUrl);
  } catch (error) {
    return Promise.reject(error);
  }
  return requestPattern(pattern);
}

export async function hasHostPermissionForUrl(rawUrl) {
  let pattern;
  try {
    pattern = originPatternForUrl(rawUrl);
  } catch {
    return false;
  }
  return hasPatternPermission(pattern);
}

export async function hasHostPermission(baseUrl) {
  let pattern;
  try {
    pattern = originPatternForBaseUrl(baseUrl);
  } catch {
    return false;
  }
  return hasPatternPermission(pattern);
}

export async function removeHostPermissionIfUnused(oldBaseUrl, newBaseUrl) {
  try {
    const oldPattern = originPatternForBaseUrl(oldBaseUrl);
    const newPattern = originPatternForBaseUrl(newBaseUrl);
    if (oldPattern === newPattern || PREGRANTED_PATTERNS.has(oldPattern)) return;
    if (!globalThis.browser?.permissions?.remove) return;
    await globalThis.browser.permissions.remove({ origins: [oldPattern] });
  } catch {
    // No es crítico si no se puede revocar.
  }
}
