export const APP_NAME = 'Bitácora';
export const APP_TAGLINE = 'Registro de estudio de inglés';
export const DEFAULT_BASE_URL = 'http://localhost:8787';
export const BROADCAST_CHANNEL = 'bitacora-sync';

export const STORAGE_KEYS = {
  settings: 'settings',
  prefs: 'prefs',
};

export const DEFAULT_SETTINGS = {
  baseUrl: DEFAULT_BASE_URL,
  apiKey: '',
  username: '',
};

export const DEFAULT_PREFS = {
  lastUsed: {
    type: '',
    source: '',
  },
};

// La extensión es solo de inglés: todas las sesiones se envían con esta área.
export const FIXED_AREA = 'ingles';

// Habilidades de inglés que ofrece el desplegable de tipo.
export const SKILL_TYPES = [
  'Listening',
  'Reading',
  'Speaking',
  'Writing',
  'Grammar',
  'Vocabulary',
  'Pronunciation',
  'Use of English',
];

// Fuentes que ofrece el desplegable de fuente.
export const DEFAULT_SOURCES = [
  'YT',
  'Series',
  'Movies',
];
