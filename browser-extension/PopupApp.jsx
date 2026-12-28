import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { SlidersHorizontal, X } from 'lucide-preact';

import { ContentField } from '../src/pages/entry-form/ContentField.jsx';
import { EnglishForm } from '../src/pages/entry-form/EnglishForm.jsx';
import { Graph } from '../src/pages/Graph.jsx';

import { createApi, friendlyApiError, isUnauthorized } from '@ext/core/api.js';
import { bindConnectionForm } from '@ext/core/connection.js';
import { FIXED_AREA } from '@ext/core/constants.js';
import { fetchUrlMetadata } from '@ext/core/metadata.js';
import { hasHostPermissionForUrl, requestHostPermissionForUrl } from '@ext/core/permissions.js';
import {
  getPrefs, getSettings, isConfigured, onStorageChanged, savePrefs, saveSettings,
} from '@ext/core/store.js';
import { announce, onAnnounce } from '@ext/core/sync.js';
import { showToast } from '@ext/core/toast.js';
import {
  currentMonthKey, durationPreview, entriesForMonth, entryMonthKey,
  formatDurationShort, formatHMS, isValidDateString, normalizeUrl, todayISO,
} from '@ext/core/util.js';

import { setDynamicSources } from './adapters/activities.js';
import { setEntries as publishEntries } from './entries-hub.js';
import { PopupRouterContext } from './router-context.js';

const AUTH_ERROR_MESSAGE = 'La API key no es válida o fue revocada. Abre la conexión para pegar una nueva o vuelve a iniciar sesión.';
const IDLE_ASSIST = { status: 'idle', message: '', canFetch: false, fetchLabel: 'Autocompletar' };
const ENGLISH_PRESET = {
  habLabel: 'Tipo',
  recLabel: 'Fuente',
  durRequired: true,
  chips: [],
};

function joinLabels(items) {
  if (items.length <= 1) return items.join('');
  if (items.length === 2) return `${items[0]} y ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

function footerText(entries) {
  const monthEntries = entriesForMonth(entries, currentMonthKey());
  if (!monthEntries.length) return 'Sin actividades este mes';
  const counts = {};
  for (const entry of monthEntries) {
    const type = String(entry.type ?? '').trim() || 'Sin tipo';
    counts[type] = (counts[type] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `${type} ${Math.round((count / monthEntries.length) * 100)}%`)
    .join(' · ');
}

function ConnectionView({ initial, canGoBack, onBack, onConnected }) {
  const mountRef = useRef(null);
  const callbacks = useRef({ onBack, onConnected });
  callbacks.current = { onBack, onConnected };

  useEffect(() => {
    const api = bindConnectionForm(mountRef.current, {
      idPrefix: 'popup-conn',
      initial,
      onConnected: (settings) => callbacks.current.onConnected(settings),
    });
    return () => api?.clearAll?.();
  }, []);

  return (
    <div class="ext-conn">
      <div class="ext-conn-head">
        <span class="font-display ext-conn-title">Conexión</span>
        {canGoBack && (
          <button
            type="button"
            class="ext-icon-btn"
            onClick={() => callbacks.current.onBack()}
            aria-label="Volver al formulario"
            title="Volver"
          >
            <X size={18} />
          </button>
        )}
      </div>
      <div ref={mountRef} />
    </div>
  );
}

export function PopupApp() {
  const [view, setView] = useState('boot');
  const [settings, setSettings] = useState(null);
  const [authError, setAuthError] = useState('');
  const [entries, setEntries] = useState([]);
  const [date, setDate] = useState(() => todayISO());
  const [tipo, setTipo] = useState('');
  const [fuente, setFuente] = useState('');
  const [contenido, setContenido] = useState('');
  const [url, setUrl] = useState('');
  const [duracion, setDuracion] = useState('');
  const [urlAssist, setUrlAssist] = useState(IDLE_ASSIST);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [router, setRouter] = useState(() => ({ location: '/', search: `month=${currentMonthKey()}` }));

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const viewRef = useRef(view);
  viewRef.current = view;
  const contenidoRef = useRef(contenido);
  contenidoRef.current = contenido;
  const duracionRef = useRef(duracion);
  duracionRef.current = duracion;
  const fuenteRef = useRef(fuente);
  fuenteRef.current = fuente;
  const urlRef = useRef(url);
  urlRef.current = url;
  const autoFilled = useRef({ content: false, duration: false, source: false });
  const activeSide = useRef('name');
  const metaSeq = useRef(0);
  const metaTimer = useRef(null);

  const routerValue = useMemo(() => ({
    location: router.location,
    search: router.search,
    navigate(to) {
      const [path, search] = String(to || '/').split('?');
      setRouter({ location: path || '/', search: search || '' });
    },
  }), [router]);

  const reloadEntries = useCallback(async (currentSettings, { silent = false } = {}) => {
    if (!isConfigured(currentSettings)) {
      setEntries([]);
      publishEntries([]);
      setView('connection');
      return;
    }
    try {
      const list = await createApi(currentSettings).getEntries();
      setEntries(list);
      publishEntries(list);
      setAuthError('');
      if (!silent && viewRef.current === 'connection') setView('main');
    } catch (error) {
      publishEntries([], { error: friendlyApiError(error, { mode: 'key' }) });
      if (silent) return;
      setAuthError(isUnauthorized(error) ? AUTH_ERROR_MESSAGE : friendlyApiError(error, { mode: 'key' }));
      setView('authError');
    }
  }, []);

  const applySettings = useCallback(async (nextSettings) => {
    setSettings(nextSettings);
    if (!isConfigured(nextSettings)) {
      setEntries([]);
      publishEntries([]);
      setView('connection');
      return;
    }
    await reloadEntries(nextSettings);
  }, [reloadEntries]);

  const handleConnected = useCallback(async (nextSettings) => {
    const saved = await saveSettings(nextSettings);
    setSettings(saved);
    await reloadEntries(saved);
    if (viewRef.current !== 'authError') {
      setView('main');
      showToast('Conexión guardada en este perfil.');
    }
  }, [reloadEntries]);

  useEffect(() => {
    let alive = true;
    async function boot() {
      const [savedSettings, prefs] = await Promise.all([getSettings(), getPrefs()]);
      if (!alive) return;
      setDate(todayISO());
      setTipo(prefs.lastUsed?.type || '');
      setFuente(prefs.lastUsed?.source || '');
      await applySettings(savedSettings);
    }
    boot();

    const offStorage = onStorageChanged((changes) => {
      if (changes.settings) getSettings().then((s) => alive && applySettings(s));
    });
    const offAnnounce = onAnnounce((message) => {
      if (!message || !alive) return;
      if (message.type === 'entries-changed' && isConfigured(settingsRef.current)) {
        reloadEntries(settingsRef.current, { silent: true });
      } else if (message.type === 'settings-changed') {
        getSettings().then((s) => alive && applySettings(s));
      }
    });
    return () => {
      alive = false;
      offStorage();
      offAnnounce();
      if (metaTimer.current) clearTimeout(metaTimer.current);
    };
  }, [applySettings, reloadEntries]);

  /* ---------- Autocompletado desde el enlace ---------- */

  function applyMetadata(meta) {
    const filled = [];
    if (meta.content && (!contenidoRef.current.trim() || autoFilled.current.content)) {
      setContenido(meta.content);
      autoFilled.current.content = true;
      setFormError('');
      filled.push('nombre');
    }
    if (meta.durationSeconds && (!duracionRef.current.trim() || autoFilled.current.duration)) {
      setDuracion(formatDurationShort(meta.durationSeconds));
      autoFilled.current.duration = true;
      filled.push('duración');
    }
    if (meta.source && (!fuenteRef.current.trim() || autoFilled.current.source)) {
      setDynamicSources([meta.source]);
      setFuente(meta.source);
      autoFilled.current.source = true;
      filled.push('fuente');
    }
    setUrlAssist({
      status: 'done',
      message: filled.length
        ? `Datos completados: ${joinLabels(filled)}.`
        : 'El enlace se leyó, pero conservé los datos que ya tenías.',
      canFetch: false,
      fetchLabel: 'Autocompletar',
    });
  }

  function lookupUrl(rawUrl, { askPermission = false } = {}) {
    const seq = ++metaSeq.current;
    if (metaTimer.current) {
      clearTimeout(metaTimer.current);
      metaTimer.current = null;
    }
    let link;
    try {
      link = normalizeUrl(rawUrl);
    } catch {
      setUrlAssist(IDLE_ASSIST);
      return;
    }
    setUrlAssist({ status: 'pending', message: 'Buscando datos del enlace…', canFetch: false });
    let permissionPromise = null;
    if (askPermission) {
      // Debe invocarse de forma síncrona desde el gesto del usuario.
      try {
        permissionPromise = requestHostPermissionForUrl(link);
      } catch {
        permissionPromise = Promise.resolve(false);
      }
    }
    (async () => {
      try {
        if (permissionPromise) {
          const granted = await permissionPromise;
          if (seq !== metaSeq.current) return;
          if (!granted) {
            setUrlAssist({
              status: 'error',
              message: 'Firefox no dio permiso para leer ese dominio.',
              canFetch: true,
              fetchLabel: 'Reintentar',
            });
            return;
          }
        } else if (!(await hasHostPermissionForUrl(link))) {
          if (seq !== metaSeq.current) return;
          setUrlAssist({
            status: 'needs-permission',
            message: 'Puedes completar los datos desde este enlace.',
            canFetch: true,
            fetchLabel: 'Autocompletar',
          });
          return;
        }
        const meta = await fetchUrlMetadata(link);
        if (seq !== metaSeq.current) return;
        applyMetadata(meta);
      } catch (error) {
        if (seq !== metaSeq.current) return;
        setUrlAssist({
          status: 'error',
          message: error?.message || 'No se pudieron obtener los datos del enlace.',
          canFetch: true,
          fetchLabel: 'Reintentar',
        });
      }
    })();
  }

  function handleContentChange(next) {
    activeSide.current = 'name';
    autoFilled.current.content = false;
    setContenido(next);
    setFormError('');
  }

  function handleUrlChange(next) {
    activeSide.current = 'url';
    setUrl(next);
    setFormError('');
    metaSeq.current += 1;
    if (metaTimer.current) clearTimeout(metaTimer.current);
    if (!next.trim()) {
      setUrlAssist(IDLE_ASSIST);
      return;
    }
    setUrlAssist({ status: 'pending', message: 'Buscando datos del enlace…', canFetch: false });
    metaTimer.current = setTimeout(() => {
      metaTimer.current = null;
      lookupUrl(next, { askPermission: false });
    }, 450);
  }

  function handleFetchClick() {
    lookupUrl(urlRef.current, { askPermission: true });
  }

  /* ---------- Envío ---------- */

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy || !settingsRef.current) return;
    setFormError('');
    const raw = {
      date: String(date || '').trim(),
      type: String(tipo || '').trim(),
      source: String(fuente || '').trim(),
      content: String(contenido || '').trim(),
      duration: String(duracion || '').trim(),
      url: String(url || '').trim(),
    };
    const errors = {};
    if (!isValidDateString(raw.date)) errors.date = 'Elige una fecha válida.';
    if (!raw.content) errors.content = 'Escribe el nombre del recurso o autocomplétalo desde el enlace.';
    if (!raw.type) errors.type = 'Elige una habilidad.';
    if (!raw.source) errors.source = 'Elige una fuente.';
    const preview = durationPreview(raw.duration);
    if (raw.duration && preview.state !== 'valid') errors.duration = preview.text;
    let normalizedUrl = '';
    if (raw.url) {
      try {
        normalizedUrl = normalizeUrl(raw.url);
      } catch (error) {
        errors.url = error.message;
      }
    }
    if (Object.keys(errors).length) {
      setFormError(Object.values(errors)[0]);
      return;
    }

    const payload = {
      date: raw.date,
      type: raw.type,
      source: raw.source,
      content: raw.content,
      duration: preview.state === 'valid' ? formatHMS(preview.seconds) : '',
      note: '',
      url: normalizedUrl,
      area: FIXED_AREA,
    };

    setBusy(true);
    try {
      const saved = await createApi(settingsRef.current).createEntry(payload);
      const nextEntries = [...entries, saved];
      setEntries(nextEntries);
      publishEntries(nextEntries);
      setContenido('');
      setUrl('');
      setDuracion('');
      autoFilled.current = { content: false, duration: false, source: false };
      activeSide.current = 'name';
      metaSeq.current += 1;
      setUrlAssist(IDLE_ASSIST);
      savePrefs({ lastUsed: { type: payload.type, source: payload.source } }).catch(() => {});
      showToast('Sesión registrada.');
      announce({ type: 'entries-changed' });
    } catch (error) {
      if (isUnauthorized(error)) {
        setAuthError(AUTH_ERROR_MESSAGE);
        setView('authError');
      } else {
        setFormError(friendlyApiError(error, { mode: 'save' }));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="ext-shell">
      {view === 'boot' && (
        <div class="ext-state">Cargando…</div>
      )}

      {view === 'authError' && (
        <div class="ext-state-card">
          <h1 class="font-display ext-state-title">No pudimos entrar a tu bitácora</h1>
          <p class="ext-state-text">{authError}</p>
          <div class="ext-state-actions">
            <button type="button" class="ext-btn primary" onClick={() => reloadEntries(settingsRef.current)}>Reintentar</button>
            <button type="button" class="ext-btn ghost" onClick={() => setView('connection')}>Revisar conexión</button>
          </div>
        </div>
      )}

      {view === 'connection' && (
        <ConnectionView
          initial={settings || {}}
          canGoBack={isConfigured(settings)}
          onBack={() => setView('main')}
          onConnected={handleConnected}
        />
      )}

      {view === 'main' && (
        <>
          <form class="ext-form" onSubmit={handleSubmit} novalidate>
            <div class="ext-form-head">
              <input
                id="popup-entry-date"
                type="date"
                value={date}
                onInput={(e) => setDate(e.currentTarget.value)}
                aria-label="Fecha"
                required
              />
              <button
                type="button"
                class="ext-icon-btn"
                onClick={() => setView('connection')}
                aria-label="Abrir ajustes"
                title="Ajustes"
              >
                <SlidersHorizontal size={18} />
              </button>
            </div>

            <div class="ext-form-body">
              <ContentField
                value={contenido}
                onChange={handleContentChange}
                url={url}
                onUrlChange={handleUrlChange}
                placeholder="Ej. The Office S01 E05"
              />

              <div class="ext-english">
                <EnglishForm
                  preset={ENGLISH_PRESET}
                  habilidad={tipo}
                  setHabilidad={setTipo}
                  recurso={fuente}
                  setRecurso={(next) => { autoFilled.current.source = false; setFuente(next); }}
                  duracion={duracion}
                  setDuracion={(next) => { autoFilled.current.duration = false; setDuracion(next); }}
                  rows={[]}
                  url=""
                  contenido={contenido}
                  setContenido={handleContentChange}
                />
              </div>

              {urlAssist.status !== 'idle' && (
                <div class="ext-assist">
                  <p class="ext-assist-msg" data-state={urlAssist.status} aria-live="polite">{urlAssist.message}</p>
                  {urlAssist.canFetch && (
                    <button type="button" class="ext-btn ghost small" onClick={handleFetchClick}>
                      {urlAssist.fetchLabel}
                    </button>
                  )}
                </div>
              )}

              {formError && <p class="ext-form-error" role="alert">{formError}</p>}

              <button type="submit" class="ext-submit" disabled={busy}>
                {busy ? 'Guardando…' : 'Registrar sesión'}
              </button>
            </div>
          </form>

          <div class="ext-graph">
            <PopupRouterContext.Provider value={routerValue}>
              <Graph vista="grilla" />
            </PopupRouterContext.Provider>
          </div>

          <footer class="ext-footer">
            <span>{footerText(entries)}</span>
          </footer>
        </>
      )}
    </div>
  );
}
