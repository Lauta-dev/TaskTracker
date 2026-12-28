import { friendlyApiError, loginAndCreateKey, testConnection } from './api.js';
import { DEFAULT_BASE_URL } from './constants.js';
import { icon } from './icons.js';
import { requestHostPermission } from './permissions.js';
import { escapeHTML, normalizeBaseUrl } from './util.js';

export function connectionFormHTML({
  idPrefix = 'conn',
  submitLabel = 'Probar y conectar',
  loginLabel = 'Iniciar sesión y crear API key',
  initial = {},
} = {}) {
  const p = idPrefix;
  const baseUrl = escapeHTML(initial.baseUrl || DEFAULT_BASE_URL);
  return `
  <form class="conn-form" novalidate>
    <div class="field">
      <label for="${p}-base">Dirección de la API</label>
      <input id="${p}-base" name="baseUrl" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="http://localhost:8787" value="${baseUrl}" required>
      <p class="hint">La API de desarrollo está en <code>http://localhost:8787</code>. Si usas otro dominio, Firefox te pedirá permiso al conectar.</p>
      <p class="field-error" data-error-for="baseUrl" hidden></p>
    </div>

    <div class="conn-block">
      <div class="conn-block-head">
        <h3 class="conn-title">Con una API key</h3>
        <p class="hint">La key se guarda solo en este perfil de Firefox.</p>
      </div>
      <div class="field">
        <label for="${p}-key">API key</label>
        <div class="input-with-button">
          <input id="${p}-key" name="apiKey" type="password" autocomplete="off" spellcheck="false" placeholder="Pega tu API key" required>
          <button type="button" class="icon-btn input-reveal" data-reveal aria-label="Mostrar API key" aria-pressed="false">${icon('eye', { size: 18 })}</button>
        </div>
        <p class="field-error" data-error-for="apiKey" hidden></p>
      </div>
      <button type="submit" class="btn primary conn-submit" data-connect>${escapeHTML(submitLabel)}</button>
    </div>

    <details class="conn-login">
      <summary>¿No tienes una API key? Créala con tu usuario</summary>
      <div class="conn-login-body">
        <p class="hint">Usamos tu usuario y contraseña una sola vez para crear una API key nueva. La contraseña no se guarda.</p>
        <div class="field-row">
          <div class="field">
            <label for="${p}-username">Usuario</label>
            <input id="${p}-username" name="username" type="text" autocomplete="username" spellcheck="false" maxlength="64" value="${escapeHTML(initial.username || '')}">
            <p class="field-error" data-error-for="username" hidden></p>
          </div>
          <div class="field">
            <label for="${p}-password">Contraseña</label>
            <input id="${p}-password" name="password" type="password" autocomplete="current-password" maxlength="200">
            <p class="field-error" data-error-for="password" hidden></p>
          </div>
        </div>
        <button type="button" class="btn secondary" data-login>${escapeHTML(loginLabel)}</button>
      </div>
    </details>

    <div class="form-alert" data-conn-alert role="alert" hidden></div>
    <p class="form-status" data-conn-status role="status" hidden></p>
  </form>`;
}

export function bindConnectionForm(container, {
  idPrefix = 'conn',
  mode = 'popup',
  initial = {},
  submitLabel = 'Probar y conectar',
  loginLabel = 'Iniciar sesión y crear API key',
  onConnected = async () => {},
} = {}) {
  container.innerHTML = connectionFormHTML({ idPrefix, submitLabel, loginLabel, initial });
  const form = container.querySelector('form');
  const baseInput = form.elements.namedItem('baseUrl');
  const keyInput = form.elements.namedItem('apiKey');
  const usernameInput = form.elements.namedItem('username');
  const passwordInput = form.elements.namedItem('password');
  const connectButton = form.querySelector('[data-connect]');
  const loginButton = form.querySelector('[data-login]');
  const revealButton = form.querySelector('[data-reveal]');
  const alertBox = form.querySelector('[data-conn-alert]');
  const statusBox = form.querySelector('[data-conn-status]');

  if (initial.apiKey) keyInput.value = initial.apiKey;

  let busy = false;
  let connectedUsername = String(initial.username || '');
  let connectedUsernameBase = connectedUsername
    ? normalizedOrEmpty(initial.baseUrl || DEFAULT_BASE_URL)
    : '';

  function normalizedOrEmpty(value) {
    try {
      return normalizeBaseUrl(value || DEFAULT_BASE_URL);
    } catch {
      return '';
    }
  }

  function clearMessages() {
    alertBox.hidden = true;
    alertBox.textContent = '';
    statusBox.hidden = true;
    statusBox.textContent = '';
  }

  function clearFieldErrors() {
    form.querySelectorAll('.field-error').forEach((el) => {
      el.hidden = true;
      el.textContent = '';
    });
    for (const input of [baseInput, keyInput, usernameInput, passwordInput]) {
      input.removeAttribute('aria-invalid');
    }
  }

  function clearAll() {
    clearMessages();
    clearFieldErrors();
  }

  function setFieldError(name, message) {
    const errorEl = form.querySelector(`[data-error-for="${name}"]`);
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = !message;
    }
    const input = form.elements.namedItem(name);
    if (input) {
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }

  function showAlert(message) {
    clearMessages();
    alertBox.textContent = message;
    alertBox.hidden = false;
  }

  function showStatus(message) {
    clearMessages();
    statusBox.textContent = message;
    statusBox.hidden = false;
  }

  function setBusy(nextBusy) {
    busy = nextBusy;
    form.classList.toggle('is-busy', busy);
    form.setAttribute('aria-busy', busy ? 'true' : 'false');
    for (const button of [connectButton, loginButton, revealButton]) {
      if (button) button.disabled = busy;
    }
    if (connectButton) {
      connectButton.textContent = busy ? 'Conectando…' : submitLabel;
    }
  }

  function reset(next = {}) {
    clearAll();
    baseInput.value = next.baseUrl || DEFAULT_BASE_URL;
    keyInput.value = String(next.apiKey || '');
    usernameInput.value = String(next.username || '');
    passwordInput.value = '';
    connectedUsername = String(next.username || '');
    connectedUsernameBase = connectedUsername
      ? normalizedOrEmpty(next.baseUrl || DEFAULT_BASE_URL)
      : '';
    keyInput.type = 'password';
    revealButton.setAttribute('aria-pressed', 'false');
    revealButton.setAttribute('aria-label', 'Mostrar API key');
    revealButton.innerHTML = icon('eye', { size: 18 });
  }

  function validateBaseUrl() {
    try {
      const normalized = normalizeBaseUrl(baseInput.value);
      setFieldError('baseUrl', '');
      baseInput.value = normalized;
      return normalized;
    } catch (error) {
      setFieldError('baseUrl', error.message);
      baseInput.focus();
      return null;
    }
  }

  async function handleConnect(event) {
    event.preventDefault();
    if (busy) return;
    clearAll();
    const baseUrl = validateBaseUrl();
    if (!baseUrl) return;
    const apiKey = keyInput.value.trim();
    if (!apiKey) {
      setFieldError('apiKey', 'Pega tu API key.');
      keyInput.focus();
      return;
    }

    // Pedir permiso debe ser lo primero que ocurre dentro del gesto del usuario.
    const permissionPromise = requestHostPermission(baseUrl);
    setBusy(true);
    try {
      const granted = await permissionPromise;
      if (!granted) {
        showAlert('Firefox necesita permiso para acceder a ese dominio. Puedes otorgarlo desde Ajustes.');
        return;
      }
      await testConnection(baseUrl, apiKey);
      const keepUsername = Boolean(connectedUsername) && connectedUsernameBase === baseUrl;
      const username = keepUsername ? connectedUsername : '';
      if (!keepUsername && connectedUsername && usernameInput.value.trim() === connectedUsername) {
        usernameInput.value = '';
      }
      connectedUsername = username;
      connectedUsernameBase = username ? baseUrl : '';
      const settings = {
        baseUrl,
        apiKey,
        username,
      };
      await onConnected(settings);
      showStatus('Conexión lista.');
    } catch (error) {
      showAlert(friendlyApiError(error, { mode: 'key' }));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin() {
    if (busy) return;
    clearAll();
    const baseUrl = validateBaseUrl();
    if (!baseUrl) return;
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    let hasErrors = false;
    if (!username) {
      setFieldError('username', 'Escribe tu usuario.');
      hasErrors = true;
    }
    if (!password) {
      setFieldError('password', 'Escribe tu contraseña.');
      hasErrors = true;
    }
    if (hasErrors) {
      (username ? passwordInput : usernameInput).focus();
      return;
    }

    // Pedir permiso debe ser lo primero que ocurre dentro del gesto del usuario.
    const permissionPromise = requestHostPermission(baseUrl);
    setBusy(true);
    const originalLabel = loginButton.textContent;
    loginButton.textContent = 'Creando API key…';
    try {
      const granted = await permissionPromise;
      if (!granted) {
        showAlert('Firefox necesita permiso para acceder a ese dominio. Puedes otorgarlo desde Ajustes.');
        return;
      }
      const created = await loginAndCreateKey(baseUrl, username, password);
      const settings = {
        baseUrl,
        apiKey: created.key,
        username: created.username || username,
      };
      connectedUsername = settings.username;
      connectedUsernameBase = baseUrl;
      keyInput.value = created.key;
      passwordInput.value = '';
      await onConnected(settings);
      showStatus('API key creada y conexión lista.');
    } catch (error) {
      showAlert(friendlyApiError(error, { mode: 'login' }));
    } finally {
      loginButton.textContent = originalLabel;
      setBusy(false);
    }
  }

  form.addEventListener('submit', handleConnect);
  loginButton.addEventListener('click', handleLogin);

  revealButton.addEventListener('click', () => {
    const showing = keyInput.type === 'text';
    keyInput.type = showing ? 'password' : 'text';
    revealButton.setAttribute('aria-pressed', String(!showing));
    revealButton.setAttribute('aria-label', showing ? 'Mostrar API key' : 'Ocultar API key');
    revealButton.innerHTML = icon(showing ? 'eye' : 'eye-off', { size: 18 });
    keyInput.focus();
  });

  baseInput.addEventListener('input', () => {
    if (!busy) clearMessages();
  });

  const api = {
    element: form,
    baseInput,
    keyInput,
    usernameInput,
    passwordInput,
    focus: () => baseInput.focus(),
    focusFirstEmpty: () => {
      if (!baseInput.value.trim()) baseInput.focus();
      else keyInput.focus();
    },
    showError: (message) => showAlert(message),
    showStatus: (message) => showStatus(message),
    clearMessages,
    clearAll,
    setBusy,
    reset,
  };

  return api;
}
