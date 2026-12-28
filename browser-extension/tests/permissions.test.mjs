import test from 'node:test';
import assert from 'node:assert/strict';

import {
  hasHostPermission,
  hasHostPermissionForUrl,
  originPatternForBaseUrl,
  originPatternForUrl,
  removeHostPermissionIfUnused,
  requestHostPermission,
  requestHostPermissionForUrl,
} from '../core/permissions.js';

function mockBrowser(t, permissions) {
  const previous = globalThis.browser;
  globalThis.browser = { permissions };
  t.after(() => {
    if (previous === undefined) delete globalThis.browser;
    else globalThis.browser = previous;
  });
}

test('originPatternForBaseUrl omite puerto, ruta y credenciales', () => {
  assert.equal(originPatternForBaseUrl('http://localhost:8787'), 'http://localhost/*');
  assert.equal(originPatternForBaseUrl('http://localhost:8787/'), 'http://localhost/*');
  assert.equal(originPatternForBaseUrl('https://api.ejemplo.com:8443/v1/'), 'https://api.ejemplo.com/*');
  assert.equal(originPatternForBaseUrl('http://127.0.0.1:9999'), 'http://127.0.0.1/*');
  assert.throws(() => originPatternForBaseUrl('ftp://ejemplo.com'));
  assert.throws(() => originPatternForBaseUrl('http://usuario:clave@ejemplo.com'));
});

test('requestHostPermission no pide permiso para localhost ni 127.0.0.1', async (t) => {
  let called = 0;
  mockBrowser(t, {
    request: async () => {
      called += 1;
      return false;
    },
  });
  assert.equal(await requestHostPermission('http://localhost:8787'), true);
  assert.equal(await requestHostPermission('http://127.0.0.1:8787'), true);
  assert.equal(called, 0);
});

test('requestHostPermission pide el patrón sin puerto y devuelve el resultado', async (t) => {
  const requests = [];
  let result = true;
  mockBrowser(t, {
    request: async (arg) => {
      requests.push(arg);
      return result;
    },
  });
  assert.equal(await requestHostPermission('https://api.ejemplo.com:9443/v1'), true);
  assert.deepEqual(requests[0], { origins: ['https://api.ejemplo.com/*'] });
  result = false;
  assert.equal(await requestHostPermission('http://otra.example:1234'), false);
  assert.deepEqual(requests[1], { origins: ['http://otra.example/*'] });
});

test('requestHostPermission devuelve false si la petición falla', async (t) => {
  mockBrowser(t, {
    request: async () => {
      throw new Error('cancelado');
    },
  });
  assert.equal(await requestHostPermission('https://api.ejemplo.com'), false);
});

test('hasHostPermission consulta permisos solo para hosts no pre concedidos', async (t) => {
  let called = 0;
  let containsResult = true;
  mockBrowser(t, {
    contains: async (arg) => {
      called += 1;
      assert.deepEqual(arg, { origins: ['https://api.ejemplo.com/*'] });
      return containsResult;
    },
  });
  assert.equal(await hasHostPermission('http://localhost:8787'), true);
  assert.equal(called, 0);
  assert.equal(await hasHostPermission('https://api.ejemplo.com:8443'), true);
  containsResult = false;
  assert.equal(await hasHostPermission('https://api.ejemplo.com'), false);
  assert.equal(called, 2);
});

test('YouTube se cubre con el permiso de www.youtube.com', async (t) => {
  assert.equal(originPatternForUrl('https://youtu.be/dQw4w9WgXcQ'), 'https://www.youtube.com/*');
  assert.equal(originPatternForUrl('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), 'https://www.youtube.com/*');
  assert.equal(originPatternForUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://www.youtube.com/*');
  assert.equal(originPatternForUrl('https://example.com/video'), 'https://example.com/*');
  assert.throws(() => originPatternForUrl('javascript:alert(1)'));

  let called = 0;
  mockBrowser(t, {
    request: async () => {
      called += 1;
      return false;
    },
    contains: async () => {
      called += 1;
      return false;
    },
  });
  assert.equal(await requestHostPermissionForUrl('https://youtu.be/dQw4w9WgXcQ'), true);
  assert.equal(await hasHostPermissionForUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(await hasHostPermissionForUrl('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(called, 0);

  assert.equal(await hasHostPermissionForUrl('https://example.com/a'), false);
  assert.equal(called, 1);
  assert.equal(await requestHostPermissionForUrl('https://example.com/a'), false);
  assert.equal(called, 2);
  assert.equal(await hasHostPermissionForUrl('javascript:alert(1)'), false);
  await assert.rejects(requestHostPermissionForUrl('javascript:alert(1)'));
});

test('removeHostPermissionIfUnused revoca solo dominios opcionales que cambiaron', async (t) => {
  const removed = [];
  mockBrowser(t, {
    remove: async (arg) => {
      removed.push(arg);
      return true;
    },
  });
  await removeHostPermissionIfUnused('http://localhost:8787', 'https://api.ejemplo.com');
  assert.equal(removed.length, 0);
  await removeHostPermissionIfUnused('https://api.ejemplo.com', 'https://api.ejemplo.com/v2');
  assert.equal(removed.length, 0);
  await removeHostPermissionIfUnused('https://api.ejemplo.com', 'http://localhost:8787');
  assert.deepEqual(removed, [{ origins: ['https://api.ejemplo.com/*'] }]);
});
